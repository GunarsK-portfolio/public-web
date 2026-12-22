import type { ContentId } from './world/level'
import type { SettingId } from './world/settings'

export type HeroClass = 'wizard' | 'fighter'

export type FrameRange = [first: number, count: number]

// Frame i is on page floor(i / perPage); (ax, ay) is the pixel that stands on the ground
export interface SheetMeta {
  fw: number
  fh: number
  cols: number
  perPage: number
  pages: number
  ax: number
  ay: number
}

// An animation holds its count of frames once for each direction
export interface ActorMeta extends SheetMeta {
  dirs: number
  anims: Record<string, FrameRange>
  // World units the feet cover in one walk cycle
  stride: number
}

export interface PropsMeta extends SheetMeta {
  index: Record<string, FrameRange>
}

export interface TilesMeta extends SheetMeta {
  index: Record<string, { wall: Record<string, FrameRange>; floor: Record<string, FrameRange> }>
}

export interface GameEvents {
  // How much of the art has loaded, from 0 to 1
  progress: (share: number) => void
  ready: () => void
  error: (error: Error) => void
  // The hero reads an object; project is the chest's
  panel: (content: ContentId, project?: number) => void
  // Once a second in a test run
  stats: (stats: GameStats) => void
}

export interface GameStats {
  loadMs: number
  fps: number
}

export interface GameOptions {
  cls: HeroClass
  setting: SettingId
  seed: number
  // How many projects get a chest
  projects: number
  reducedMotion: boolean
  // A test run shows its figures and is reachable as window.__game
  test: boolean
  on: GameEvents
}

export interface GameHandle {
  // Hands the hero to the player; until then the crypt is a backdrop
  start: () => void
  setClass: (cls: HeroClass) => void
  destroy: () => void
}
