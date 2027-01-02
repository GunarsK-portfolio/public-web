import { readonly, ref } from 'vue'
import { isHeroClass } from '../game/rules/classes'
import type { HeroClass } from '../game/types'
import { BOSS_KINDS, type BossKind } from '../game/world/bosses'
import { isSettingId, type SettingId } from '../game/world/settings'
import { readStored, store } from '../utils/storage'

interface GameSave {
  cls: HeroClass
  // The last place he was in, if any
  setting?: SettingId | undefined
  sound: boolean
  // The visitor left the game for the plain version, which then opens in its place
  plain: boolean
  // The bosses whose painted figure he has won
  figures: BossKind[]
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
  return {
    cls: isHeroClass(data.cls) ? data.cls : 'wizard',
    setting: isSettingId(data.setting) ? data.setting : undefined,
    sound: data.sound !== false,
    plain: data.plain === true,
    figures: BOSS_KINDS.filter(
      (kind) => Array.isArray(data.figures) && data.figures.includes(kind)
    ),
  }
}

const save = ref(read())

let isStored = true

// Another tab may have changed what is stored; where storing fails, the page's own save is the newest
const newest = () => (isStored ? read() : save.value)

const updateSave = (change: Partial<GameSave>) => {
  save.value = { ...newest(), ...change }
  isStored = store(STORAGE_KEY, JSON.stringify(save.value))
}

const winFigure = (boss: BossKind) =>
  updateSave({ figures: [...new Set([...newest().figures, boss])] })

// What the game remembers of a visitor
export const useGameSave = () => {
  save.value = newest()
  return { save: readonly(save), updateSave, winFigure }
}
