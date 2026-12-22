import type { Point } from './iso'
import type { PanelId } from './world/level'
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

// The hero's figures as the globes show them
export interface Vitals {
  health: number
  maxHealth: number
  resource: number
  maxResource: number
}

// A room's or an object's name, and what of the portfolio it holds
export interface Titled {
  title: string
  about?: string | undefined
}

// What the hero knows of a cell: null is nothing, lit is floor in sight
export type MapCell = 'floor' | 'lit' | 'wall' | null

export interface MapView {
  width: number
  height: number
  cells: MapCell[]
  hero: Point
  // The objects found
  marks: (Point & { isRead: boolean })[]
}

export interface GameEvents {
  // How much of the art has loaded, from 0 to 1
  progress: (share: number) => void
  ready: () => void
  error: (error: Error) => void
  hud: (vitals: Vitals) => void
  // At most five times a second, while something on it changes
  map: (map: MapView) => void
  // The object pointed at, else the one the hero is on his way to or could use
  target: (target: Titled | undefined) => void
  // The hero finds a room
  card: (card: Titled) => void
  toast: (kind: 'success' | 'info', text: string) => void
  // The hero reads an object; project is the chest's
  panel: (content: PanelId, project?: number) => void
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
  sound: boolean
  // A test run shows its figures and is reachable as window.__game
  test: boolean
  on: GameEvents
}

export interface GameHandle {
  // Hands the hero to the player; until then the crypt is a backdrop
  start: () => void
  setClass: (cls: HeroClass) => void
  setSound: (isOn: boolean) => void
  pause: () => void
  // Gives the hero his keys back too
  resume: () => void
  // Another level, a backdrop until start()
  newRun: (seed: number) => void
  destroy: () => void
}
