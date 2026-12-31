import { scatterOf } from '../../art/bursts'
import { blueOf, colourOf, coloursOf, greenOf, redOf } from '../../art/palette'
import type { Around, Picture } from '../../art/pictures'
import { pixelsOf } from '../../art/px'
import { stillOf } from '../../art/sheets'
import { isAway, onFloor, type Point } from '../../iso'
import type { Act } from '../../rules/act'
import { bent } from '../trails'
import { SHEET } from './steel'

// The dead of his order: his own pictures, black, with an edge of cold light, and in rags from the knee down

// The axe up, drawn back, coming over and down
export type Move = 'up' | 'back' | 'over' | 'down'
// One of the four ways along the walls, as his second attack is drawn that way
export interface Facing {
  way: Point
  direction: number
  // Its picture of each move
  moves: Record<Move, number>
  // Where the head of the axe is when it is up and when it is down, in pixels from his feet, and the bend of the way between
  up: Point
  down: Point
  bend: Point
}
export const FACINGS: readonly [Facing, ...Facing[]] = [
  {
    way: { x: 1, y: 0 },
    direction: 2,
    moves: { up: 5, back: 5, over: 6, down: 7 },
    up: { x: 33, y: -57 },
    down: { x: 27, y: -5 },
    bend: { x: 52, y: -36 },
  },
  {
    way: { x: 0, y: 1 },
    direction: 0,
    moves: { up: 2, back: 3, over: 1, down: 7 },
    up: { x: -22, y: -55 },
    down: { x: 4, y: 8 },
    bend: { x: -47, y: -26 },
  },
  {
    way: { x: -1, y: 0 },
    direction: 6,
    moves: { up: 3, back: 2, over: 5, down: 7 },
    up: { x: 5, y: -59 },
    down: { x: -28, y: -4 },
    bend: { x: -56, y: -35 },
  },
  {
    way: { x: 0, y: -1 },
    direction: 4,
    moves: { up: 4, back: 5, over: 3, down: 1 },
    up: { x: 20, y: -61 },
    down: { x: 27, y: -20 },
    bend: { x: 34, y: -45 },
  },
]
// Where the head of the axe of one who stands there meets the floor
export const headFrom = (at: Point, { down }: Facing) => onFloor(at, down)

interface Look {
  move: Move
  // How far they lean, next to their height
  leans: number
  // Whether the way of the axe shines
  shines?: boolean
  // Other rags
  rags?: number
  // Quarters of them that are ash
  gone?: number
}
const LOOKS = {
  stands: { move: 'down', leans: 0 },
  waits: { move: 'over', leans: 0.08 },
  draws: { move: 'back', leans: -0.12 },
  runs: { move: 'up', leans: 0.2 },
  flutters: { move: 'up', leans: 0.27, rags: 5 },
  strikes: { move: 'over', leans: 0.28 },
  lands: { move: 'down', leans: 0.3, shines: true },
  drags: { move: 'down', leans: 0.3 },
  trails: { move: 'down', leans: 0.38, rags: 5 },
  crumbles: { move: 'down', leans: 0.34, gone: 1 },
  scatters: { move: 'down', leans: 0.34, gone: 2 },
  vanishes: { move: 'down', leans: 0.34, gone: 3 },
} satisfies Record<string, Look>
export type LookName = keyof typeof LOOKS
export const LOOK_NAMES = Object.keys(LOOKS) as LookName[]

// The size of one of their pictures, and where their feet are on it
export const AROUND: Around = { w: 220, h: 160, x: 110, y: 118 }
// Where his own picture begins on it
const LEFT = AROUND.x - SHEET.x

// The same for the same place
export const grain = scatterOf(12.9898, 78.233, 43758.5453)

// The black in the rift and in them
export const HOLLOW = '#07050b'
const DARK = colourOf(HOLLOW)
// Of the light on their edges: from the rift, at the rim, and at its brightest
const RIFT = colourOf('#4f7cc0')
const RIM = colourOf('#8fb0dc')
const BRIGHT = colourOf('#d8eeff')
const CLOTH = coloursOf(['#0c0a13', '#1c1a2a', '#33344a', '#5a6280'])
const IRON = coloursOf(['#4a5872', '#7c90b0', '#b4c8e0', '#f4fbff'])
const ironAt = (tone: number) => IRON[tone] ?? DARK

export const deadPicture = (act: Act, facing: Facing, name: LookName): Picture =>
  act.picture(`dead-${name}-${facing.direction}`, AROUND.w, AROUND.h, (_, pen, copy) => {
    const look: Look = LOOKS[name]
    const { move, leans, shines = false, gone = 0 } = look
    const { way, direction, moves } = facing
    const still = copy(stillOf('reviewer', 'attack2', direction, moves[move]))
    const his = pixelsOf(still, 0, 0, SHEET.w, SHEET.h)
    const picture = pen.createImageData(AROUND.w, AROUND.h)
    const pixels = new Uint32Array(picture.data.buffer)
    // To the right of the screen or to the left; seen from the front they lean less
    const side = way.x - way.y
    const slant = side * leans * (way.y > 0 ? 0.4 : 1)
    const dot = (x: number, y: number, colour: number) => {
      pixels[y * AROUND.w + x + Math.round(slant * (AROUND.y - y))] = colour
    }
    const pixelAt = (x: number, y: number) => his[y * SHEET.w + x - LEFT] ?? 0
    const toneAt = toneOf(facing, look.rags ?? 1, pixelAt)
    for (let y = 2; y < AROUND.h; y++)
      for (let x = LEFT; x < LEFT + SHEET.w; x++) {
        const flake = gone && grain(x >> 1, y >> 1)
        if (pixelAt(x, y) && flake >= gone / 4)
          dot(x, y - Math.floor(flake * gone * 6), toneAt(x, y))
      }
    // Seen from the front the haft is lost before his robe
    if (move === 'down' && way.y > 0 && !gone)
      for (let i = 0; i < 82; i++) {
        const colour = i % 2 ? DARK : ironAt(1)
        dot(AROUND.x + 9 - (i >> 4) + (i % 2), AROUND.y - 36 + (i >> 1), colour)
      }
    if (shines) paintWay(facing, side, dot)
    pen.putImageData(picture, 0, 0)
  })

// What becomes of a pixel of his: the axe stays steel, the robe turns black, and its edges catch the light
function toneOf({ way }: Facing, rags: number, pixelAt: (x: number, y: number) => number) {
  const side = way.x - way.y
  const { x: middle, y: feet } = AROUND
  const isOn = (x: number, y: number) => pixelAt(x, y) > 0
  return (x: number, y: number) => {
    const pixel = pixelAt(x, y)
    const [red, green] = [redOf(pixel), greenOf(pixel)]
    const isRed = red > 60 && red > green * 1.45
    const tone = Math.min(3, Math.floor((red * 3 + green * 6 + blueOf(pixel)) / 620))
    const isAxe = y < feet - 53 || y > feet + (way.y > 0 ? 1 : 4) || side * (x - middle) > 16
    // The haft is dark with one light edge
    if (isAxe) return tone && !isRed ? ironAt(tone) : isOn(x, y - 1) ? DARK : ironAt(1)
    if (isRed) return isAway(way) ? RIFT : DARK
    if (y > feet - 10 * grain(x >> 2, rags) - 6 * grain(x >> 1, rags + 1)) return 0
    // The upper edge of helmet and shoulders shines, and his front in the light of the rift; the hood is black inside
    const isEdge = isOn(x - 1, y) && isOn(x, y - 1) && !(isOn(x - 2, y) && isOn(x, y - 2))
    if (isEdge) return y < feet - 30 ? BRIGHT : RIM
    if (y < feet - 43 && !isAway(way)) return DARK
    if (isOn(x + side, y) && !isOn(x + 2 * side, y)) return RIFT
    return CLOTH[isAway(way) ? tone >> 1 : tone] ?? DARK
  }
}

// The way the head of the axe has come, thin where it began
function paintWay(
  { up, down, bend }: Facing,
  side: number,
  dot: (x: number, y: number, colour: number) => void
) {
  const way = bent(up, bend, down)
  for (let t = 0; t < 1; t += 0.008) {
    const { x, y } = way(t)
    const wide = 6 * t ** 1.5
    for (let i = 0; i <= wide; i++) {
      const colour = i < wide * 0.4 ? BRIGHT : ironAt(i < wide * 0.75 ? 2 : 1)
      dot(AROUND.x + Math.round(x) - side * i, AROUND.y + Math.round(y), colour)
    }
  }
}
