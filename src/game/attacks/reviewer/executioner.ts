import { INK } from '../../art/palette'
import type { Around, Pen, Picture } from '../../art/pictures'
import { between, penOn, Px } from '../../art/px'
import { stillOf } from '../../art/sheets'
import { clamp, DEGREE, mix } from '../../iso'
import type { Act } from '../../rules/act'
import { COLD, SHEET } from './steel'

// The Code Reviewer as executioner: his own picture bent and stretched row by row, with arms, a leg and a larger axe painted anew

// In pixels from his feet, as he looks down to the right
type Spot = readonly [right: number, up: number]
export const AROUND: Around = { w: 150, h: 142, x: 60, y: 116 }

// Dark to light: his robe and his steel, and the lines around them
const CLOTH = ['#585760', '#7b7b84', '#a9a3a4', '#c3c0c0', '#dfe0e2'] as const
const IRON = ['#585760', '#8b95a7', '#b9b7b8', '#d4d6da', '#ffffff'] as const
const HAFT = ['#5e1a23', '#a5513f'] as const
const SEAM = '#3c3844'
const HEM = '#97262e'

// Of a pixel ahead of him the eye sees so much to the right and so much down
const AHEAD = { right: 0.71, down: 0.354 }
// How far up his hips are, how long his back is, and his two shoulders
const HIPS = 13
const SPINE = 27
const SHOULDERS: Record<'far' | 'near', Spot> = { far: [10, 36], near: [-4, 36] }
// The picture of his walk with the widest stride
export const STRIDE = 5

interface Pose {
  // The axe, in degrees from upright
  axe: number
  // His lower hand, and how far up the haft the other one holds it
  right: number
  up: number
  grip: number
  // How he bows, lunges, and how his cloak flies
  bow: number
  lunge: number
  flies: number
}
const pose = (
  axe: number,
  right: number,
  up: number,
  grip: number,
  bow: number,
  lunge: number,
  flies: number
): Pose => ({ axe, right, up, grip, bow, lunge, flies })

// The moments of the blow, in this order; between two he is on his way from one to the other
export const MOMENTS = {
  low: 0,
  raised: 1,
  bent: 2,
  falling: 3,
  landed: 4,
  sunk: 5,
  heaved: 6,
  loose: 7,
} as const
const LOW = pose(-76, 9, 36, 11, 0, 0, 0)
const POSES = [
  LOW,
  pose(-8, 13, 45, 15, 0, 0, 0),
  pose(-30, 9, 45, 15, -0.005, 0, 0),
  pose(62, 21, 40, 11, 0.004, 0.6, 0.6),
  pose(116, 21, 18, 11, 0.009, 1, 1),
  pose(118, 21, 17, 11, 0.011, 1.15, 0),
  pose(106, 17, 23, 11, 0.003, 1, 0),
  pose(70, 15, 34, 11, 0, 0.4, 0.4),
]
function poseAt(moment: number): Pose {
  const i = Math.min(Math.floor(moment), POSES.length - 2)
  const [from, to] = [POSES[i] ?? LOW, POSES[i + 1] ?? LOW]
  const at = (key: keyof Pose) => mix(from[key], to[key], moment - i)
  return pose(at('axe'), at('right'), at('up'), at('grip'), at('bow'), at('lunge'), at('flies'))
}

// So many pictures from one moment to the next as the axe goes up, and once it is down
const STEPS = { slow: 12, fast: 4 }
export function roundOf(moment: number) {
  const steps = moment < MOMENTS.falling ? STEPS.slow : STEPS.fast
  return Math.round(moment * steps) / steps
}

const shape = (px: Px, colour: string, spots: readonly Spot[]) =>
  px.polygon(
    spots.map(([right, up]) => [AROUND.x + right, AROUND.y - up] as const),
    colour
  )
// The same around a spot
const shapeAt = (px: Px, colour: string, [right, up]: Spot, spots: readonly Spot[]) =>
  shape(
    px,
    colour,
    spots.map(([x, y]) => [right + x, up + y])
  )

// Where a spot of him goes: his back bows from the hips, his head stays as it is, and in a lunge the hips sink and go forward
function placeOf([right, up]: Spot, moment: number): Spot {
  const { bow, lunge } = poseAt(moment)
  const back = clamp(up - HIPS, 0, SPINE)
  const head = Math.max(0, up - HIPS - SPINE)
  const share = clamp(up / 16, 0, 1) * lunge
  const sunk = Math.abs(bow) * back * back * 0.5 + Math.max(0, bow) * head * 12 + 4 * share
  return [right + bow * back * (back + head / 2) + 6 * share, up - sunk]
}

// A spot of the axe, so far up the haft from his lower hand and so far out to the edge; torn loose it shrinks to the one of his own pictures
export function axeSpot(moment: number, long: number, out: number): Spot {
  const { axe, right, up } = poseAt(moment)
  const size = 1 - 0.22 * Math.max(0, moment - MOMENTS.heaved)
  const [sin, cos] = [Math.sin(axe * DEGREE) * size, Math.cos(axe * DEGREE) * size]
  const ahead = sin * long + cos * out
  return [right + ahead * AHEAD.right, up + cos * long - sin * out - ahead * AHEAD.down]
}

// The axe, up the haft and out to the edge
export const EDGE: readonly Spot[] = [
  [27, 19],
  [31, 23],
  [39, 23],
  [43, 19],
]
export const BACK: readonly Spot[] = [
  [42, 0],
  [42, -5],
  [40, -11],
  [36, -11],
  [35, 0],
]
// A bar along the haft, from and to, and out to both sides
const bar = (from: number, to: number, left: number, right = left, wider = 0): Spot[] => [
  [from, -left],
  [from, right],
  [to, right && right + wider],
  [to, -left - wider],
]
const AXE: readonly { colour: string; spots: readonly Spot[] }[] = [
  // The haft and its long socket
  { colour: HAFT[0], spots: bar(-10, 26, 1.4) },
  { colour: HAFT[1], spots: bar(-10, 26, 1.4, 0) },
  { colour: IRON[1], spots: bar(24, 42, 2, 2, 0.4) },
  { colour: IRON[3], spots: bar(24, 42, 2, 0, 0.4) },
  // The blunt back
  { colour: IRON[1], spots: BACK },
  {
    colour: IRON[0],
    spots: [
      [38, 0],
      [38, -11],
      [36, -11],
      [35, 0],
    ],
  },
  // The narrow neck
  { colour: IRON[1], spots: [[35, 0], [35, 10], ...EDGE, [40, 10], [41, 0]] },
  {
    colour: IRON[0],
    spots: [
      [35, 0],
      [35, 10],
      [27, 19],
      [31, 20],
      [37.5, 10],
      [37.5, 0],
    ],
  },
  // The bevel and the white edge
  { colour: IRON[2], spots: [...EDGE, [39, 18], [31, 18]] },
  { colour: IRON[4], spots: [...EDGE, [38.5, 20.6], [31, 20.6]] },
]

function drawAxe(px: Px, moment: number) {
  for (const { colour, spots } of AXE)
    shape(
      px,
      colour,
      spots.map(([long, out]) => axeSpot(moment, long, out))
    )
  if (moment < MOMENTS.landed || moment > MOMENTS.heaved) return
  // What is deep in the floor is not seen
  for (let x = 14; x < AROUND.w - AROUND.x; x++)
    px.pen.clearRect(AROUND.x + x, AROUND.y + (x >> 1), 1, AROUND.h)
}

function drawFist(px: Px, [right, up]: Spot) {
  const [left, top] = [Math.round(AROUND.x + right) - 2, Math.round(AROUND.y - up) - 2]
  px.dots(left, top, ['.###.', '#####', '#####', '####.'], IRON[0])
    .dots(left, top, ['.###.', '##.#.', '.#.#.'], IRON[1])
    .dots(left, top, ['.##..'], IRON[3])
}

// Where each tone of a limb begins, from its side in the shade to the one in the light, as shares of its width to either side
const ROUNDS = [-1, -0.35, 0.25, 0.75]
// From one spot to another, so many pixels to each side
function drawLimb(px: Px, from: Spot, to: Spot, wide: number, colours: readonly string[]) {
  const [right, up] = [to[0] - from[0], to[1] - from[1]]
  const share = (wide * (right < -up ? -1 : 1)) / (Math.hypot(right, up) || 1)
  const beside = ([x, y]: Spot, far: number): Spot => [
    x - up * share * far,
    y + right * share * far,
  ]
  colours.forEach((colour, i) => {
    const begins = ROUNDS[i] ?? 0
    shape(px, colour, [beside(from, 1), beside(to, 1), beside(to, begins), beside(from, begins)])
  })
}

// An arm in steel, in a sleeve that hangs torn from the elbow
interface Arm {
  // Pixels its elbow is out to the right, or to the left below zero, and so much lower
  reach: number
  sags: number
  // The share of the forearm the sleeve covers, and the pixels it hangs down
  sleeve: number
  hangs: number
  tones: readonly string[]
}
// The torn ends of the folds, and their tones
const FOLDS = [0.8, 1, 0.7, 0.95, 0.75, 1.05]
const FOLD_TONES = [1, 2, 0, 2, 1, 0, 1]

function drawArm(px: Px, shoulder: Spot, hand: Spot, { reach, sags, sleeve, hangs, tones }: Arm) {
  const [right, up] = [hand[0] - shoulder[0], hand[1] - shoulder[1]]
  const bend = Math.sqrt(Math.max(0, (reach * reach) / (right * right + up * up) - 0.25))
  const out = Math.sign(reach) * bend
  const elbow: Spot = [
    shoulder[0] + right / 2 - up * out,
    shoulder[1] + up / 2 + right * out - sags,
  ]
  const upper = between(shoulder, elbow, 0.5)
  const cuff = between(elbow, hand, sleeve)
  drawLimb(px, elbow, hand, 2.4, [IRON[0], IRON[1], IRON[1], IRON[3]])
  const [first, last] = [
    Math.min(upper[0], elbow[0], cuff[0]),
    Math.max(upper[0], elbow[0], cuff[0]),
  ]
  for (let i = 0, x = first; x <= last; i++, x++) {
    const far = x - elbow[0]
    const end = far < 0 === upper[0] < elbow[0] ? upper : cuff
    const top = AROUND.y - between(elbow, end, Math.min(1, far / (end[0] - elbow[0]) || 0))[1]
    const long = hangs * (FOLDS[i % FOLDS.length] ?? 1) * (1 - Math.abs(far) / (last - first) / 2)
    const tone = tones[FOLD_TONES[i % FOLD_TONES.length] ?? 0] ?? SEAM
    const column = AROUND.x + x
    px.line(column, top, column, top + long, tone).line(
      column,
      top + long,
      column,
      top + long + 1,
      HEM
    )
  }
  const [dark = SEAM, middle = SEAM] = tones
  drawLimb(px, shoulder, elbow, 3.6, tones.slice(0, 3))
  shapeAt(px, middle, elbow, [
    [-3, 1],
    [0, 3.6],
    [3, 1],
    [0, -3],
  ])
  drawLimb(px, elbow, cuff, 3.4, tones.slice(0, 4))
  for (const fold of [0.35, 0.7])
    drawLimb(px, between(shoulder, elbow, fold), between(shoulder, elbow, fold + 0.08), 2.4, [dark])
  drawLimb(px, cuff, between(elbow, hand, sleeve + 0.06), 3.6, [HEM])
}

// Each on its own, with a line around it in that colour, over the one before
function layers(pen: Pen, all: readonly (readonly [line: string, draw: (px: Px) => void])[]) {
  for (const [line, draw] of all) {
    const px = new Px(AROUND.w, AROUND.h)
    draw(px)
    pen.drawImage(px.outline(line).canvas, 0, 0)
  }
}

// The axe and his arms, what of them is before his body or what is behind it: raised, the axe and the arm stretched up to it are behind his helmet
export function armsPicture(act: Act, moment: number, isFront: boolean): Picture {
  const key = `arms-${moment}-${isFront ? 'front' : 'back'}`
  return act.picture(key, AROUND.w, AROUND.h, (_, pen) => {
    const [low, high] = [axeSpot(moment, 0, 0), axeSpot(moment, poseAt(moment).grip, 0)]
    const { far, near } = SHOULDERS
    const arm = (line: string, shoulder: Spot, hand: Spot, look: Arm) => {
      const draw = (px: Px) => drawArm(px, placeOf(shoulder, moment), hand, look)
      return [line, draw] as const
    }
    const axe = [INK, (px: Px) => drawAxe(px, moment)] as const
    const fists = [
      INK,
      (px: Px) => {
        for (const hand of [low, high]) drawFist(px, hand)
      },
    ] as const
    const light = CLOTH.slice(1)
    if (moment < MOMENTS.falling) {
      const bent = { reach: -9.5, sags: 6, sleeve: 0.1, hangs: 7, tones: CLOTH }
      const raised = { reach: 13.5, sags: 0, sleeve: 0.5, hangs: 10, tones: light }
      return layers(
        pen,
        isFront ? [arm(SEAM, far, low, bent), fists] : [axe, arm(INK, near, high, raised)]
      )
    }
    const lowered = { reach: -10, sags: 0, sleeve: 0.5 }
    const front = arm(SEAM, near, low, { ...lowered, hangs: 10, tones: light })
    const back = arm(INK, far, high, { ...lowered, hangs: 6, tones: CLOTH })
    layers(pen, isFront ? [axe, front, fists] : [back])
  })
}

// The leg he throws his weight on: the robe over his knee, a steel greave and the shoe
function drawLeg(px: Px, moment: number) {
  const lunge = 5 * poseAt(moment).lunge
  const knee: Spot = [13 + lunge, 11]
  const foot: Spot = [11 + lunge, -2]
  drawLimb(px, knee, foot, 2.6, [SEAM, IRON[0], IRON[1], IRON[3]])
  shapeAt(px, IRON[0], foot, [
    [-2, 2],
    [3, 2],
    [8, -3],
    [0, -4],
  ])
  shapeAt(px, IRON[1], foot, [
    [1, 2],
    [3, 2],
    [7, -2],
    [4, -1],
  ])
  drawLimb(px, placeOf([4, 16], moment), knee, 4.5, CLOTH.slice(0, 4))
  shapeAt(px, IRON[1], knee, [
    [-3, -1],
    [0, 3],
    [3, -1],
    [0, -4],
  ])
}

// His own picture without his axe, row by row from his feet up, on the legs of a step of his walk, or with both feet set
export function bodyPicture(act: Act, at: number, step: number | undefined): Picture {
  // His back bends less than his arms, so fewer pictures of it will do
  const moment = Math.round(at * 4) / 4
  const key = `body-${moment}-${step ?? 'set'}`
  return act.picture(key, AROUND.w, AROUND.h, (_, pen, copy) => {
    const { lunge, flies } = poseAt(moment)
    const upright = penOn(AROUND.w, AROUND.h)
    const copyOf = (animation: string, picture: number) =>
      copy(stillOf('reviewer', animation, 2, picture)).canvas
    const standing = copyOf('attack2', 5)
    const walking = step === undefined ? undefined : copyOf('walk', step)
    for (let up = -8; up < 68; up++) {
      const isStep = walking !== undefined && up < 18
      const [x, y] = placeOf([-30, up], moment)
      // In a lunge his front shoe is painted anew
      const wide = !isStep ? 42 : lunge && up < 5 ? 30 : 38
      const [left, top] = [AROUND.x + Math.round(x), AROUND.y - Math.round(y)]
      const row = [40, SHEET.y - up, wide, 1, left, top, wide, 1] as const
      upright.drawImage(isStep ? walking : standing, ...row)
    }
    for (let x = 0; x < AROUND.w; x++) {
      const flown = Math.round(flies * 0.03 * Math.max(0, AROUND.x - 4 - x) ** 2)
      pen.drawImage(upright.canvas, x, 0, 1, AROUND.h, x, -flown, 1, AROUND.h)
    }
    if (lunge >= 0.5) layers(pen, [[SEAM, (px) => drawLeg(px, moment)]])
  })
}

// The streak behind the edge as it falls: thin where it was, broad where it is
export const streakPicture = (act: Act) =>
  act.picture('streak', AROUND.w, AROUND.h, (px) => {
    const parts = 40
    const { bent } = MOMENTS
    const strips = [
      { long: 28, wide: 5, tail: 0.5, colour: COLD[1] },
      { long: 33, wide: 9, tail: 0.25, colour: COLD[3] },
      { long: 38, wide: 8, tail: 0, colour: COLD[4] },
    ]
    for (const { long, wide, tail, colour } of strips) {
      const at = (i: number, side: number) => {
        const half = 0.5 + (wide * (i / parts - tail)) / (1 - tail) / 2
        return axeSpot(bent + (i / parts) * 0.999, long + side * half, 20)
      }
      for (let i = tail * parts; i < parts; i++)
        shape(px, colour, [at(i, -1), at(i, 1), at(i + 1, 1), at(i + 1, -1)])
    }
  })
