import { beforeAll, describe, expect, it } from 'vitest'
import {
  SignJWT,
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type CryptoKey,
  type JWTVerifyGetKey,
} from 'jose'
import { TEAM_DOMAIN, isOwner } from './identity'

// A throwaway key pair made for these tests: no real Cloudflare tokens are used.
let privateKey: CryptoKey
let otherPrivateKey: CryptoKey
let keys: JWTVerifyGetKey

beforeAll(async () => {
  const pair = await generateKeyPair('RS256')
  privateKey = pair.privateKey
  otherPrivateKey = (await generateKeyPair('RS256')).privateKey
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'test', alg: 'RS256' }
  keys = createLocalJWKSet({ keys: [jwk] })
})

async function token(
  claims: { email?: string; aud?: string; iss?: string; expSeconds?: number } = {},
  signWith: CryptoKey = privateKey,
): Promise<string> {
  return new SignJWT({ email: claims.email ?? 'owner@example.com' })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuer(claims.iss ?? TEAM_DOMAIN)
    .setAudience(claims.aud ?? 'aud-123')
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + (claims.expSeconds ?? 300))
    .sign(signWith)
}

const env = { OWNER_EMAIL: 'Owner@Example.com', ACCESS_AUD: 'aud-123' }

function request(jwt?: string): Request {
  return new Request(
    'https://example.com/api/me',
    jwt ? { headers: { 'Cf-Access-Jwt-Assertion': jwt } } : {},
  )
}

describe('isOwner', () => {
  it("says yes for the owner's valid token, ignoring letter case", async () => {
    expect(await isOwner(request(await token()), env, keys)).toBe(true)
  })

  it("says no for someone else's valid token", async () => {
    const jwt = await token({ email: 'gavin@example.com' })
    expect(await isOwner(request(jwt), env, keys)).toBe(false)
  })

  it('says no with no token', async () => {
    expect(await isOwner(request(), env, keys)).toBe(false)
  })

  it('says no for a token signed by a different key', async () => {
    const jwt = await token({}, otherPrivateKey)
    expect(await isOwner(request(jwt), env, keys)).toBe(false)
  })

  it('says no for the wrong audience or issuer', async () => {
    expect(await isOwner(request(await token({ aud: 'someone-else' })), env, keys)).toBe(false)
    expect(
      await isOwner(request(await token({ iss: 'https://evil.example.com' })), env, keys),
    ).toBe(false)
  })

  it('says no for an expired token', async () => {
    const jwt = await token({ expSeconds: -60 })
    expect(await isOwner(request(jwt), env, keys)).toBe(false)
  })

  it('says no when OWNER_EMAIL or ACCESS_AUD is missing', async () => {
    const jwt = await token()
    expect(await isOwner(request(jwt), { ACCESS_AUD: 'aud-123' }, keys)).toBe(false)
    expect(await isOwner(request(jwt), { OWNER_EMAIL: 'owner@example.com' }, keys)).toBe(false)
  })

  it('says yes in local development only for the exact dev setting', async () => {
    expect(await isOwner(request(), { DEV_TREAT_AS_OWNER: 'true' }, keys)).toBe(true)
    expect(await isOwner(request(), { DEV_TREAT_AS_OWNER: 'yes' }, keys)).toBe(false)
  })
})
