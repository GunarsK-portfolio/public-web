import {
  cellsAround,
  depthAt,
  EIGHTH,
  lengthOf,
  ORIGIN,
  toScreen,
  turned,
  wrap,
  type Point,
} from '../iso'
import { BOSSES } from '../rules/bosses'
import { MONSTERS } from '../rules/monsters'
import type { BossKind } from '../world/bosses'
import { BANES, SHAPES, SOFT, TONGUE_ORIGIN } from './effects'
import { Flames, lookOf } from './flames'
import type { Pen } from './pictures'
import {
  breathAt,
  BREATHING,
  frameOf,
  MONSTER_SHEETS,
  mouthOf,
  paceOf,
  pageAt,
  rangeOf,
  TILES,
  variantAt,
  type Sheet,
} from './sheets'

// For how many pictures one that ends is seen at its end before it starts over, and a fall
const RESTS = 6
const LIES = 14

const STONE = rangeOf(TILES.meta.index.crypt?.floor, 'stone')

// A frame of a sheet, standing on that point
function drawFrame(pen: Pen, sheet: Sheet, page: HTMLImageElement, i: number, { x, y }: Point) {
  const { fw, fh, ax, ay, cols } = sheet.meta
  const at = pageAt(sheet, i)[1]
  const [left, top] = [(at % cols) * fw, Math.floor(at / cols) * fh]
  pen.drawImage(page, left, top, fw, fh, x - ax, y - ay, fw, fh)
}

// A boss on a patch of the crypt's floor, as the page beside the game shows it
export class Turntable {
  // The files it is drawn from, in the order they are wanted in
  readonly urls: string[]
  private readonly sheet
  private readonly shadow = SOFT.shadow()
  private readonly banes = BANES.map((key) => SHAPES[key]())
  private readonly flames = new Flames(() => true)
  // At first it faces the visitor
  private direction = 1
  private animation = 'idle'
  // Seconds into it
  private time = 0

  constructor(
    private readonly kind: BossKind,
    // For who wants no motion the flames neither flicker nor sway
    private readonly isStill = false
  ) {
    this.sheet = MONSTER_SHEETS[kind]
    this.urls = [...TILES.urls, ...this.sheet.urls]
  }

  // How many of its files an animation needs
  filesFor(animation: string) {
    const { dirs, anims } = this.sheet.meta
    const [first, count] = rangeOf(anims, animation)
    return TILES.urls.length + pageAt(this.sheet, first + count * dirs - 1)[0] + 1
  }

  play(animation: string) {
    this.animation = animation
    this.time = 0
  }

  // So many eighths round to the right, and the fire in the air with it
  turn(by: number) {
    this.direction = wrap(this.direction + by, 8)
    for (const tongue of this.flames.tongues)
      Object.assign(tongue, turned(tongue, -by * EIGHTH), { way: turned(tongue.way, -by * EIGHTH) })
  }

  // Lets so many seconds pass; whether the animation has come to its end, from which the next step starts it over
  update(dt: number) {
    const { kind, direction, flames, lasts } = this
    this.time = (this.time % lasts) + dt
    if (this.isBreathing && this.time >= BREATHING.draws)
      flames.spit(mouthOf(kind, direction, breathAt(this.time)), dt)
    flames.update(dt)
    return this.time >= lasts
  }

  // Seconds until there is another picture to draw
  get next() {
    const { time, lasts } = this
    const { count, fps, isRound } = this.pace
    if (this.isBreathing || this.flames.tongues.length) return 0
    const shown = Math.floor(time * fps) + 1
    return (isRound || shown < count ? shown / fps : lasts) - time
  }

  // As large as what its frames hold fits in whole pixels, or as much smaller as it has to be; files: those of its urls that are there
  draw(pen: Pen, [floor, ...pages]: readonly HTMLImageElement[]) {
    const { kind, direction, animation, time, sheet, shadow } = this
    const frame = frameOf(kind, animation, direction, time)
    const page = pages[pageAt(sheet, frame)[0]]
    if (!floor || !page) return
    const { fw, fh, ax, ay } = sheet.meta
    const { width, height } = pen.canvas
    const [sides, top, bottom] = BOSSES[kind].spare
    const high = fh - top - bottom
    const fit = Math.min(width / (fw - 2 * sides), height / high)
    const zoom = fit < 1 ? fit : Math.floor(fit)
    const [x, y] = [width / 2 + (ax - fw / 2) * zoom, height / 2 + (ay - top - high / 2) * zoom]
    pen.resetTransform()
    pen.clearRect(0, 0, width, height)
    pen.imageSmoothingEnabled = false
    pen.setTransform(zoom, 0, 0, zoom, Math.round(x), Math.round(y))

    this.drawFloor(pen, floor)
    const size = MONSTERS[kind].shadow
    const [w, h] = [shadow.width * size, shadow.height * size]
    if (animation !== 'die') pen.drawImage(shadow, -w / 2, 1 - h / 2, w, h)
    this.drawFlames(pen, true)
    drawFrame(pen, sheet, page, frame, ORIGIN)
    this.drawFlames(pen, false)
  }

  // The stones around it, fainter and fainter
  private drawFloor(pen: Pen, page: HTMLImageElement) {
    const reach = Math.round(2.5 + MONSTERS[this.kind].radius)
    for (const cell of cellsAround(ORIGIN, reach)) {
      pen.globalAlpha = Math.max(0, 1 - lengthOf(cell) / (reach + 0.5)) ** 1.4
      drawFrame(pen, TILES, page, variantAt(cell, STONE), toScreen(cell))
    }
    pen.globalAlpha = 1
  }

  // Those behind the boss, or those before it
  private drawFlames(pen: Pen, isBehind: boolean) {
    for (const tongue of this.flames.tongues) {
      if (depthAt(tongue, 'dust') < depthAt(ORIGIN, 'body') !== isBehind) continue
      const { picture, height, scale, opacity, turn } = lookOf(tongue, this.isStill)
      const image = this.banes[picture]
      if (!image) continue
      const { x, y } = toScreen(tongue)
      const [w, h] = [image.width * scale, image.height * scale]
      pen.save()
      pen.translate(x, y - height)
      pen.rotate(turn)
      pen.globalAlpha = opacity
      pen.drawImage(image, -w * TONGUE_ORIGIN[0], -h * TONGUE_ORIGIN[1], w, h)
      pen.restore()
    }
  }

  private get pace() {
    return paceOf(this.kind, this.animation)
  }

  // How long it takes, with the rest at its end
  private get lasts() {
    const { count, fps, isRound } = this.pace
    if (isRound) return count / fps
    return (count + (this.animation === 'die' ? LIES : RESTS)) / fps
  }

  private get isBreathing() {
    return this.animation === 'breath' && this.time < BREATHING.draws + BREATHING.breathes
  }
}
