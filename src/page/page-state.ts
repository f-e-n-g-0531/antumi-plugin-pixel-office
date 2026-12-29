import { rosterState, type Roster } from './roster.ts'

const limit = 32 * 1024
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length

export function storedPreferences(input: unknown) {
  return input && typeof input === 'object' && 'roster' in input ? input : undefined
}

export function readSettings(input: unknown, defaultAnimations = true) {
  const wrapped = storedPreferences(input)
  const ids = wrapped && 'favorites' in wrapped && Array.isArray(wrapped.favorites) ? wrapped.favorites : []
  const savedAnimations = wrapped && 'animations' in wrapped ? wrapped.animations !== false : undefined
  return {
    roster: wrapped ? wrapped.roster : input,
    animations: savedAnimations ?? defaultAnimations,
    favorites: new Set<string>(ids.filter(id => typeof id === 'string' && id.trim())),
  }
}

// Preserve the legacy bare roster when no optional settings are needed. Never
// replace the last good host state with a partial write, even for multibyte IDs.
export function savedOffice(roster: Roster | null, animations: boolean, favorites: ReadonlySet<string>, extra = {}) {
  const options = { ...extra, ...(!animations && { animations: false }),
    ...(favorites.size > 0 && { favorites: [...favorites] }) }
  const wrap = Object.keys(options).length > 0
  const overhead = wrap ? bytes({ ...options, roster: null }) - 4 : 0
  const data = rosterState(roster, limit - overhead)
  const state = wrap ? { ...options, roster: data } : data
  if (bytes(state) > limit) throw new RangeError('Office state exceeds 32 KiB')
  return state
}
