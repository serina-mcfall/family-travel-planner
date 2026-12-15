import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'

// Cloudflare Access's sign-in address for this app. Not a secret.
export const TEAM_DOMAIN = 'https://misty-dust-df25.cloudflareaccess.com'

export interface IdentityEnv {
  OWNER_EMAIL?: string // a Worker secret, so the email isn't in the code
  ACCESS_AUD?: string // the Access application's audience tag, also a secret
  DEV_TREAT_AS_OWNER?: string // set only by `npm run dev:api`
}

// Cloudflare's public keys for checking sign-in passes. jose fetches and
// caches them, so this is made once and reused.
export const accessKeys: JWTVerifyGetKey = createRemoteJWKSet(
  new URL(`${TEAM_DOMAIN}/cdn-cgi/access/certs`),
)

// Is the person asking the app's owner? Cloudflare Access adds a signed pass
// (a JWT) to every signed-in request; its signature, issuer, audience and
// expiry are checked before its email is trusted. Anything missing or
// invalid means "no", so the family key is never used by accident.
export async function isOwner(
  request: Request,
  env: IdentityEnv,
  keys: JWTVerifyGetKey,
): Promise<boolean> {
  if (env.DEV_TREAT_AS_OWNER === 'true') return true

  const token = request.headers.get('Cf-Access-Jwt-Assertion')
  if (!token || !env.OWNER_EMAIL || !env.ACCESS_AUD) return false

  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: TEAM_DOMAIN,
      audience: env.ACCESS_AUD,
    })
    return (
      typeof payload.email === 'string' &&
      payload.email.toLowerCase() === env.OWNER_EMAIL.toLowerCase()
    )
  } catch {
    return false
  }
}
