import { AIDS, BANE, BLAZE, BLOOD, BONE, FIRE, FROST, INK, STEEL, WOOD } from './palette'
import { penOn, Px } from './px'

type Stop = [offset: number, colour: string]

// A torch flame, leaning left at -1, upright at 0, right at 1
const flame = (lean: number) =>
  new Px(7, 11)
    .ellipse(3.5, 7.5, lean ? 3 : 2.6, 3.4, FIRE[0])
    .polygon(
      [
        [3.5 + lean * 0.8, 0.5],
        [6, 7],
        [1, 7],
      ],
      FIRE[1]
    )
    .ellipse(3.5, 8, 1.8, 2.2, FIRE[2])
    .ellipse(3.5, 8.5, 0.9, 1.2, FIRE[3]).canvas

// Two pictures of a flying flame, its tail to the left
const fire = (size: number, step: number) => {
  const c = size / 2
  const core = Math.max(1, c - 5.5)
  return new Px(size, size)
    .ellipse(c - 1, c, c - 1.5 - step / 2, c - 2.5, FIRE[0])
    .ellipse(c, c, c - 2.5, c - 3.2, FIRE[1])
    .ellipse(c + 0.5, c, c - 4, c - 4.5, FIRE[2])
    .ellipse(c + 1, c, core, core, FIRE[3])
    .dots(1 + step, c - 2, ['#'], FIRE[1])
    .dots(step, c + 2, ['#'], FIRE[0]).canvas
}

// A tongue of flame, its tip up and its base round, in hard bands; of the four each is smaller and more ragged
function tongue(step: number, colours: readonly string[]) {
  const [width, height] = [14, 20]
  const size = 1 - step * 0.16
  return new Px(width, height).each((x, y) => {
    // From its tip to its base, and how wide it is there
    const down = ((y + 0.5) / height - 1 + size) / size
    if (down < 0) return undefined
    const isBase = down > 0.7
    const round = isBase ? Math.sqrt(1 - ((down - 0.7) / 0.3) ** 2) : (down / 0.7) ** 0.85
    const wide = round * size * (step === 3 ? 0.8 : 1)
    const sway = Math.sin(down * 7 + step * 1.9) * 0.16 * (1 - down)
    const off = Math.abs((x + 0.5) / (width / 2) - 1 - sway)
    const isFork = step >= 2 && down < 0.35 && off < 0.12 * size
    if (wide <= 0.05 || off >= wide || isFork) return undefined
    const out = off / wide
    // The first of these it does not reach
    const band = [
      out <= 0.82,
      out <= 0.6 && down >= 0.25,
      out <= 0.36 && down >= 0.45,
      down >= 0.62,
      false,
    ].indexOf(false)
    return colours[Math.max(0, band - (step === 3 ? 1 : 0))] ?? INK
  }).canvas
}

// A speck of dust is so many pixels wide and high
export const SPECK = 2

// Each hard-edged picture by the key its texture gets
export const SHAPES = {
  'flame-0': () => flame(-1),
  'flame-1': () => flame(0),
  'flame-2': () => flame(1),
  'bolt-0': () => fire(12, 0),
  'bolt-1': () => fire(12, 1),
  'fireball-0': () => fire(16, 0),
  'fireball-1': () => fire(16, 1),
  'tongue-0': () => tongue(0, BLAZE),
  'tongue-1': () => tongue(1, BLAZE),
  'tongue-2': () => tongue(2, BLAZE),
  'tongue-3': () => tongue(3, BLAZE),
  'bane-0': () => tongue(0, BANE),
  'bane-1': () => tongue(1, BANE),
  'bane-2': () => tongue(2, BANE),
  'bane-3': () => tongue(3, BANE),
  dart: () =>
    new Px(7, 7)
      .dots(
        0,
        0,
        ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
        FROST[2]
      )
      .dots(2, 2, ['.#.', '###', '.#.'], STEEL[3]).canvas,
  arrow: () =>
    new Px(18, 5)
      .dots(4, 2, ['##########'], WOOD[1])
      .dots(1, 2, ['###'], WOOD[0])
      .dots(1, 1, ['###', '', '###'], BONE[1])
      .dots(0, 1, ['#', '', '#'], BLOOD[0])
      .dots(14, 1, ['#.', '##', '#.'], STEEL[1])
      .dots(16, 2, ['#'], STEEL[2])
      .outline(INK).canvas,
  web: () =>
    new Px(8, 8).ellipse(4, 4, 3.5, 3.5, BONE[1]).ellipse(4, 4, 1.8, 1.8, STEEL[3]).outline(INK)
      .canvas,
  speck: () =>
    new Px(SPECK, SPECK).dots(0, 0, Array<string>(SPECK).fill('#'.repeat(SPECK)), STEEL[3]).canvas,
  // Around the hero's feet while Shield or Action Surge lasts
  ring: () =>
    new Px(40, 22).ellipse(20, 11, 19, 10, AIDS.shield, 0.9).ellipse(20, 11, 15, 7, FROST[3], 0.88)
      .canvas,
}

// The four pictures of a tongue of flame, and of a dragon's; origin: the point of one that is where it flies
export const TONGUES = ['tongue-0', 'tongue-1', 'tongue-2', 'tongue-3'] as const
export const BANES = ['bane-0', 'bane-1', 'bane-2', 'bane-3'] as const
export const TONGUE_ORIGIN = [0.5, 0.75] as const

// Three pixels wide, five high
const DIGITS = [
  ['###', '#.#', '#.#', '#.#', '###'],
  ['.#.', '##.', '.#.', '.#.', '###'],
  ['###', '..#', '###', '#..', '###'],
  ['###', '..#', '###', '..#', '###'],
  ['#.#', '#.#', '###', '..#', '..#'],
  ['###', '#..', '###', '..#', '###'],
  ['###', '#..', '###', '#.#', '###'],
  ['###', '..#', '.#.', '.#.', '.#.'],
  ['###', '#.#', '###', '#.#', '###'],
  ['###', '#.#', '###', '..#', '###'],
]

export function numberIn(amount: number, colour: string) {
  const digits = [...String(amount)]
  const px = new Px(digits.length * 4 + 1, 7)
  digits.forEach((digit, i) => px.dots(1 + i * 4, 1, DIGITS[Number(digit)] ?? [], colour))
  return px.outline(INK).canvas
}

function soft(width: number, height: number, stops: Stop[]) {
  const pen = penOn(width, height)
  const gradient = pen.createRadialGradient(0, 0, 0, 0, 0, width / 2)
  for (const [offset, colour] of stops) gradient.addColorStop(offset, colour)
  pen.translate(width / 2, height / 2)
  pen.scale(1, height / width)
  pen.fillStyle = gradient
  pen.fillRect(-width / 2, -width / 2, width, width)
  return pen.canvas
}

// A round glow, from its middle to its edge; so far out is its rim
const halo =
  (core: string, rim: string, edge: string, out = 0.4) =>
  () =>
    soft(64, 64, [
      [0, core],
      [out, rim],
      [1, edge],
    ])

// Each soft picture by the key its texture gets
export const SOFT = {
  glow: halo('rgba(255,190,110,0.9)', 'rgba(255,140,60,0.35)', 'rgba(255,120,40,0)', 0.35),
  glowBlue: halo('rgba(150,200,255,0.9)', 'rgba(90,150,255,0.3)', 'rgba(60,100,255,0)'),
  glowRed: halo('rgba(255,90,60,0.95)', 'rgba(220,40,30,0.35)', 'rgba(200,20,20,0)'),
  glowGold: halo('rgba(255,230,140,0.9)', 'rgba(240,190,70,0.3)', 'rgba(240,180,40,0)'),
  glowGreen: halo('rgba(170,255,130,0.9)', 'rgba(70,210,80,0.32)', 'rgba(30,140,50,0)'),
  scorch: () =>
    soft(48, 24, [
      [0, 'rgba(8,4,4,0.85)'],
      [0.55, 'rgba(30,14,8,0.5)'],
      [1, 'rgba(30,14,8,0)'],
    ]),
  shadow: () =>
    soft(26, 12, [
      [0, 'rgba(0,0,0,0.55)'],
      [0.7, 'rgba(0,0,0,0.3)'],
      [1, 'rgba(0,0,0,0)'],
    ]),
}

// How a glow is drawn
export interface GlowArt {
  key: keyof typeof SOFT
  scale: number
  alpha: number
}

export type TextureKey = keyof typeof SHAPES | keyof typeof SOFT
