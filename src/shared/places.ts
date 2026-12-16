// The key a place name is remembered under, so "  Wellington " and
// "wellington" find the same spot on the map.
export function nameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}
