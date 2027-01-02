import type { Point } from './iso'
import type { AbilityId } from './rules/abilities'
import type { Aid, Choice, Rest, Run } from './run'
import type { BossKind } from './world/bosses'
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
  // How far through an attack its blow lands, from 0 to 1
  impact?: Record<string, number[]>
  // Of one that breathes fire, by direction and then by picture of its breath
  mouth?: Mouth[][]
}

// Where it is in cells from the feet and above them, and the way the head points there
export interface Mouth {
  x: number
  y: number
  h: number
  fx: number
  fy: number
  fh: number
}

export interface HeroMeta extends ActorMeta {
  // World units the feet cover in one walk cycle
  stride: number
}

export interface PropsMeta extends SheetMeta {
  index: Record<string, FrameRange>
}

export interface TilesMeta extends SheetMeta {
  // A place in water has no walls
  index: Record<string, { wall?: Record<string, FrameRange>; floor: Record<string, FrameRange> }>
}

// What a button of the HUD does
export type ActionId = AbilityId | 'potion'

// The hero's figures as the HUD shows them
export interface Vitals extends Pick<
  Run,
  'health' | 'resource' | 'level' | 'experience' | 'potions' | 'scrolls' | 'second'
> {
  maxHealth: number
  maxResource: number
  // What helps him now
  aid?: Aid | undefined
  // Those he cannot use again yet
  rests: Partial<Record<AbilityId, Rest>>
}

// A name, and the line under it
export interface Titled {
  title: string
  about?: string | undefined
}

// What the readout names; a monster has its health there
export interface Target extends Titled {
  health?: number
  maxHealth?: number
  // The lair's keeper
  isFinal?: boolean
}

// How long the page shows a banner
export const BANNER_SECONDS = 2.2

// What the hero knows of a cell: null is nothing, lit is floor in sight
export type MapCell = 'floor' | 'lit' | 'water' | 'wall' | null

export interface MapView {
  width: number
  height: number
  cells: MapCell[]
  hero: Point
  // The objects found
  marks: (Point & { isRead: boolean })[]
  // The monsters in sight
  foes: Point[]
}

// What the HUD shows, as the game tells it
export interface HudView {
  vitals?: Vitals
  map?: MapView
  target?: Target | undefined
  banner?: Titled | undefined
  // How often he had not enough mana or stamina
  refusals: number
}

export interface GameEvents {
  // How much of the art has loaded, from 0 to 1
  progress: (share: number) => void
  ready: () => void
  error: (error: Error) => void
  hud: (vitals: Vitals) => void
  // Now and then, while something on it changes
  map: (map: MapView) => void
  // What is pointed at, else the monster he is on his way to or hit a moment ago, else the lair's keeper, else what he is on his way to or could use
  target: (target: Target | undefined) => void
  // The hero finds a room, reaches a level or opens the lair or the hoard; one after another
  banner: (banner: Titled) => void
  toast: (kind: 'success' | 'info', text: string) => void
  // The hero reads an object; project is the chest's
  panel: (content: PanelId, project?: number) => void
  // He picks up the painted figure of a boss; one after another
  figure: (boss: BossKind) => void
  // Only its cost keeps an ability from him
  refused: () => void
  // The hero lies dead
  died: () => void
  // Once a second in a test run
  stats: (stats: GameStats) => void
}

export interface GameStats {
  loadMs: number
  fps: number
}

export interface GameOptions extends Choice {
  // How many projects get a chest
  projects: number
  reducedMotion: boolean
  sound: boolean
  // A test run shows its figures and is reachable as window.__game
  test: boolean
  on: GameEvents
}

export interface GameHandle {
  // Hands the hero to the player; until then the level is a backdrop
  start: () => void
  setClass: (cls: HeroClass) => void
  setSound: (isOn: boolean) => void
  // A button of the HUD: an ability finds its own monster
  use: (id: ActionId) => void
  pause: () => void
  // Gives the hero his keys back too
  resume: () => void
  // After his death: where he began, for as long as it takes
  rise: () => void
  // Another level, a backdrop until start()
  newRun: (seed: number, setting: SettingId) => void
  destroy: () => void
}
