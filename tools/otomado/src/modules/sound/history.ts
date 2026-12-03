import { ALL_CATEGORIES, type SoundEvent } from '../../types'
import { loadJSON } from '../../lib/storage'

export const HISTORY_KEY = 'otomado:soundHistory:v1'
export const SAVE_HISTORY_KEY = 'otomado:saveSoundHistory:v1'
export const MAX_EVENTS = 50

export function readSavedHistory(): SoundEvent[] {
  const value = loadJSON<unknown>(HISTORY_KEY, [])
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  return value.filter((item): item is SoundEvent => {
    if (!item || typeof item !== 'object' ||
      typeof item.id !== 'string' || !item.id || seen.has(item.id) ||
      !ALL_CATEGORIES.includes(item.category) || typeof item.at !== 'number' ||
      !Number.isFinite(new Date(item.at).getTime()) ||
      !Number.isFinite(item.score) || item.score < 0 || item.score > 1 ||
      (item.className !== undefined && typeof item.className !== 'string')) return false
    seen.add(item.id)
    return true
  }).slice(0, MAX_EVENTS)
}
