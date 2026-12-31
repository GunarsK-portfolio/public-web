import { within } from '../../art/bursts'
import { blueOf, greenOf, redOf } from '../../art/palette'
import type { Copy, Pen, Picture } from '../../art/pictures'
import { pixelsOf } from '../../art/px'
import { stillOf } from '../../art/sheets'
import {
  along,
  asideOf,
  distance,
  farAlong,
  onFloor,
  partWay,
  towards,
  turned,
  type Point,
} from '../../iso'
import type { Act } from '../../rules/act'
import type { Thing } from '../../rules/things'
import { swungAt, type Swung } from '../trails'
import { CENSER, endAt, IRON, pose, SHEET } from './pole'
import { chanceOf, EARTH, HEAT, LIT, PIT } from './tones'

// What glows of him: the iron, the fire that runs along the haft, and while the iron is white all of him, dark against it

// The row of his picture in which his robe begins
const BELT = 50
// A pixel of it and those round it
const AROUND = [0, 1, -1, SHEET.w, -SHEET.w, SHEET.w + 1, -SHEET.w - 1]
// Pixels the censer hangs below the end of the haft
const HANGS = 9
// Of the block of iron, half its length along the haft and half its width, in pixels
const BLOCK = { long: 5, wide: 8.5 }
// The hottest it gets, when he himself is but a shape before it
export const WHITE = 5
// The picture in which the iron is in the floor, and the way he faces when his back hides it then
const DOWN = 5
const AWAY = 5

interface Glow {
  // Of his blow with the hammer, and the way he faces in it
  picture: number
  facing: number
  // How far along the haft the fire is, from 0 at the censer to 1 at the iron and on
  fire: number
  // How hot the iron is: its place among the colours of heat, or 0
  iron: number
}

const haftIn = (picture: number): Swung => {
  const [angle, cells, up] = swungAt(CENSER, picture)
  return [angle, cells, up + HANGS]
}
const hides = ({ picture, facing }: Glow) => picture === DOWN && facing === AWAY
const heatOf = (tone: number) => HEAT[Math.max(0, tone)]

// A pixel of his picture: how far from the middle of the iron, how far along the haft from its other end, and beside it
interface Place extends Point {
  i: number
  away: number
  far: number
  beside: number
}

// Paints what glows of him in one of his pictures; lean: how far he is turned while the iron is in the floor
class Painter {
  private readonly pixels: Uint32Array
  // Where the iron and the other end of the haft are on it, and how long the haft is
  private readonly head: Point
  private readonly coals: Point
  private readonly long: number
  private readonly isDown: boolean
  private readonly isHidden: boolean
  // Raised and in the floor the block of it is added, or its spikes alone would look like a flame
  private readonly hasBlock: boolean
  private readonly places: Place[]
  // How bright a dark and a light plate of the iron are
  private readonly dark: number
  private readonly light: number

  constructor(
    copy: Copy,
    private readonly glow: Glow,
    private readonly lean: number
  ) {
    const { picture, facing, iron } = glow
    const still = copy(stillOf('check', 'attack', facing, picture))
    this.pixels = pixelsOf(still, 0, 0, SHEET.w, SHEET.h)
    this.head = along(SHEET, endAt(swungAt(IRON, picture), facing), 1)
    this.coals = along(SHEET, endAt(haftIn(picture), facing), 1)
    this.long = distance(this.coals, this.head)
    this.isDown = picture === DOWN
    this.isHidden = hides(glow)
    this.hasBlock = !this.isHidden && (this.isDown || (iron > 2 && picture !== 4))
    this.places = this.placesOf()
    const plates = this.places
      .filter((place) => this.isIron(place))
      .map(({ i }) => this.plateAt(i))
      .sort((p, q) => p - q)
    this.dark = plates[Math.floor(plates.length * 0.4)] ?? 0
    this.light = plates[Math.floor(plates.length * 0.75)] ?? 0
  }

  paint(pen: Pen) {
    const isWhite = this.glow.iron === WHITE
    for (const place of this.places) {
      const tone =
        this.toneOfIron(place) ??
        this.toneOfHaft(place) ??
        (isWhite ? this.toneOfShape(place) : undefined)
      if (!tone) continue
      pen.fillStyle = tone
      pen.fillRect(place.x, place.y, 1, 1)
    }
  }

  // All that can be painted: what is his, what is round the iron, and where his robe will hang
  private placesOf() {
    const { head, coals, long } = this
    const isWhite = this.glow.iron === WHITE
    const way = towards(coals, head)
    const aside = asideOf(way)
    const places: Place[] = []
    for (let y = 0; y < SHEET.h; y++)
      for (let x = 0; x < SHEET.w; x++) {
        const i = y * SHEET.w + x
        const away = distance({ x, y }, head)
        const isRobe = isWhite && y >= BELT && Math.abs(x - SHEET.x) < 14
        if (away > 24 && !isRobe && !this.isHis(i)) continue
        const beside = Math.abs(farAlong(head, { x, y }, aside))
        places.push({ x, y, i, away, far: long + farAlong(head, { x, y }, way), beside })
      }
    return places
  }

  private isHis(i: number) {
    return Boolean(this.pixels[i])
  }

  private brightAt(i: number) {
    const pixel = this.pixels[i] ?? 0
    return redOf(pixel) + greenOf(pixel) + blueOf(pixel)
  }

  // Of the pixels round it too, or all would be specks
  private plateAt(i: number) {
    let sum = 0
    for (const off of AROUND) sum += this.brightAt(i + off)
    return sum / AROUND.length
  }

  // The iron is the hammer he really has, its own light and shade turned to heat; what is paler than it is his robe
  private isIron({ i, away }: Place) {
    if (this.isDown || away >= 10.5 || !this.isHis(i)) return false
    return this.glow.picture < 4 || this.brightAt(i) < 430
  }

  private isBlock({ far, beside }: Place, more = 0) {
    const isNear = Math.abs(far - this.long) < BLOCK.long + more
    return this.hasBlock && isNear && beside < BLOCK.wide + more
  }

  // An empty one where the floor hides it
  private toneOfIron(place: Place) {
    const { isDown, isHidden, long, head, lean, dark, light } = this
    const { iron } = this.glow
    const { i, x, y, away, far, beside } = place
    const isSunk = isDown && !isHidden
    const rim = Math.round(head.y + 6 - (x - head.x) * Math.tan(lean))
    if (isSunk && away < 13 && y >= rim - 1) return this.isHis(i) ? PIT : ''
    if (iron && this.isBlock(place)) {
      const isEdge = !this.isBlock(place, -1)
      return heatOf(iron - (isEdge ? 2 : far < long - 2 ? 1 : 0))
    }
    // The end of the haft, soon cold again
    if (isSunk && beside < 1.6 && far < long && away < 20)
      return iron > 3 ? heatOf(iron - (away < 11 ? 2 : 3)) : EARTH.stone[4]
    if (isDown && this.isBlock(place, 1.2)) return PIT
    if (!iron || !this.isIron(place)) return undefined
    const plate = this.plateAt(i)
    return heatOf(iron - (plate < dark ? 2 : plate < light ? 1 : 0))
  }

  // A short fire on its way, red steel behind it, never across his helmet; and hot under the iron
  private toneOfHaft({ i, x, y, away, far, beside }: Place) {
    const { picture, fire, iron } = this.glow
    const wide = away < 17 && picture < 4 ? 4.5 : 2.6
    if (far <= 6 || far >= this.long || beside >= wide || !this.isHis(i)) return undefined
    const bright = this.brightAt(i)
    if (bright >= 460) return undefined
    const behind = fire * this.long - far
    const isBare = Math.abs(x - SHEET.x) > 7 || y > BELT - 6
    if (behind > 0 && away > 8 && isBare && (behind < 12 || bright > 230))
      return heatOf(behind < 12 ? 4 - Math.floor(behind / 4) : 1)
    if (this.isHidden || away >= 6 * iron - 4) return undefined
    return heatOf(iron - 2 - Math.floor((away - 8) / 6) - (bright < 150 ? 1 : 0))
  }

  // In that light he is black: his armour is just seen and edged with it, his robe hangs straight, without the train and the feet
  private toneOfShape(place: Place) {
    const { i, x, y, away, far, beside } = place
    const [deep, aside, isHis] = [(y - BELT) / 34, Math.abs(x - SHEET.x), this.isHis(i)]
    if (isHis && deep < 0) {
      if (!this.isHis(i - SHEET.w)) return heatOf(away < 26 ? 3 : away < 44 ? 2 : 1)
      const plate = this.plateAt(i)
      return plate < 230 ? PIT : plate < 350 ? EARTH.stone[0] : LIT.stone[0]
    }
    const isPole = beside < 4 && far > -7 && far < this.long
    if (isHis && (isPole || distance(place, this.coals) < 11))
      return this.plateAt(i) < 330 ? PIT : EARTH.stone[1]
    const hem = SHEET.y + 3 - aside ** 2 / 70 - 1.5 * chanceOf(x >> 1)
    if (deep < 0 || y > hem || aside > (isHis ? 10 : 7) + 7 * deep) return undefined
    const fold = (x - SHEET.x) / (8 + 7 * deep)
    return [-0.55, 0.3].some((at) => Math.abs(fold - at) < 0.06) ? EARTH.stone[0] : PIT
  }
}

export const glowPicture = (act: Act, glow: Glow, lean: number): Picture => {
  const { picture, facing, fire, iron } = glow
  const key = `glow-${picture}-${facing}-${Math.round(fire * 12)}-${iron}`
  return act.picture(key, SHEET.w, SHEET.h, (_, pen, copy) =>
    new Painter(copy, glow, lean).paint(pen)
  )
}

// Lies over him and shows how hot the pole is in the picture he holds
export class Heat {
  private readonly skin: Thing
  private readonly halo: Thing

  constructor(
    private readonly act: Act,
    private readonly lean: number
  ) {
    const { boss } = act
    this.skin = act.putDouble(boss, { isLit: false })
    this.halo = act.glow('glow', { layer: 'spark', isLit: false, alpha: 0, holder: boss.monster })
  }

  // shine: how bright the air about it is, nearer: how much further forward the pole is than he. Tells where the fire is
  show(glow: Glow, shine: number, nearer = 0): Point & { height: number } {
    const { act, skin, halo, lean } = this
    const { boss } = act
    const { lift, aside, turn } = boss
    const { picture, facing, fire, iron } = glow
    const isWhite = iron === WHITE
    pose(boss, 'attack', picture, facing)
    boss.isVisible = !isWhite
    Object.assign(skin, {
      art: glowPicture(act, glow, lean),
      height: lift,
      aside,
      turn,
      // Struck away from the eye it is behind his back
      z: hides(glow) ? -0.5 : 0.5 + Math.max(0, nearer),
      // In the floor it goes on glowing while he is hit
      body: isWhite && picture !== DOWN ? boss.monster : undefined,
    })
    const share = iron ? 1 : fire
    const [from, to] = [endAt(haftIn(picture), facing), endAt(swungAt(IRON, picture), facing)]
    const at = turned(partWay(from, to, share), turn)
    // To the side by cells, so that it is lit and sorted there
    const place = { ...onFloor(boss, { x: at.x, y: 0 }), height: lift - at.y }
    Object.assign(halo, place, {
      z: hides(glow) ? -10 : 0,
      art: iron > 2 ? 'glowGold' : 'glow',
      alpha: shine,
      scale: 0.6 + shine * 0.9 + within([0, 0.06]),
    })
    return place
  }

  remove() {
    this.skin.remove()
    this.halo.remove()
  }
}
