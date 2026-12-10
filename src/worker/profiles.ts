import type { Profile } from '../shared/types'

const KEY = 'profiles'

// Returns [] when nothing has been saved yet.
export async function readProfiles(kv: KVNamespace): Promise<Profile[]> {
  const saved = await kv.get<Profile[]>(KEY, 'json')
  return saved ?? []
}

// Replaces the whole list. Callers must validate first.
export async function writeProfiles(kv: KVNamespace, profiles: Profile[]): Promise<void> {
  await kv.put(KEY, JSON.stringify(profiles))
}
