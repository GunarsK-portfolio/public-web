import { readonly, ref } from 'vue'
import { isHeroClass } from '../game/rules/classes'
import type { HeroClass } from '../game/types'
import { readStored, store } from '../utils/storage'

interface GameSave {
  cls: HeroClass
  // The visitor left the game for the plain version, which then opens in its place
  plain: boolean
}

const STORAGE_KEY = 'game'

// Unknown or broken data reads as empty
const read = (): GameSave => {
  let data: Partial<Record<keyof GameSave, unknown>> = {}
  try {
    data = Object(JSON.parse(readStored(STORAGE_KEY) ?? '')) as typeof data
  } catch {
    // Nothing stored, or not JSON
  }
  return { cls: isHeroClass(data.cls) ? data.cls : 'wizard', plain: data.plain === true }
}

const save = ref(read())

// Read again first, so another tab's change is kept
const updateSave = (change: Partial<GameSave>) => {
  save.value = { ...read(), ...change }
  store(STORAGE_KEY, JSON.stringify(save.value))
}

// What the game remembers of a visitor
export const useGameSave = () => ({ save: readonly(save), updateSave })
