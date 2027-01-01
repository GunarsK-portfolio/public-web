import { frameAlong, MONSTER_SHEETS, shareOf } from '../art/sheets'
import type { Still } from '../art/pictures'
import { along, mix, offset, turned, type Point } from '../iso'
import { easeOf, type Act, type Ease } from './act'
import type { Monster } from './monster'

interface Playing {
  animation: string
  seconds: number
  from: number
  to: number
  isRound: boolean
  time: number
}

// Where a place of its picture is seen from its feet on the floor, in pixels, as it stands now: at its size, leaning and in the air
export function seenAt(
  { scale, turn, lift }: Pick<Actor, 'scale' | 'turn' | 'lift'>,
  place: Point
): Point {
  const { x, y } = turned(place, turn)
  return { x: x * scale, y: y * scale - lift }
}

// A boss in the hands of a script, and how it is drawn as long as it is
export class Actor {
  // Pixels to the right of its place
  aside = 0
  // Its width and height next to its own, below zero turned round left to right
  sx = 1
  sy = 1
  // Radians it leans to the right
  turn = 0
  // What is left of its shadow
  shade = 1
  tint: string | undefined
  isVisible = true
  // Neither pointed at nor hit
  isOutOfReach = false
  // He may strike it now: it turns nothing back
  isOpen = false
  // Its animation, and how far through it is, from 0 to 1
  picture: [animation: string, share: number] | undefined
  private playing: Playing | undefined
  // How often its walk has gone round
  private gait = 0

  constructor(
    readonly act: Act,
    readonly monster: Monster
  ) {}

  // Until it is over, it falls or it is dazed; what a script still asks of it then moves nothing
  get isOn() {
    return this.monster.actor === this
  }

  get x() {
    return this.monster.x
  }

  set x(x: number) {
    if (this.isOn) this.monster.x = x
  }

  get y() {
    return this.monster.y
  }

  set y(y: number) {
    if (this.isOn) this.monster.y = y
  }

  get direction() {
    return this.monster.direction
  }

  set direction(direction: number) {
    if (this.isOn) this.monster.direction = direction
  }

  // The same with its pictures turned round left to right counted from 8 on
  get facing() {
    return this.direction + (this.sx < 0 ? 8 : 0)
  }

  set facing(facing: number) {
    this.direction = facing % 8
    this.sx = facing > 7 ? -1 : 1
  }

  // Pixels above the floor
  get lift() {
    return this.monster.lift
  }

  set lift(lift: number) {
    if (this.isOn) this.monster.lift = lift
  }

  get scale() {
    return this.monster.scale
  }

  // The radius it walks with
  get radius() {
    return this.monster.radius
  }

  // Its shadow at its size, next to a hero's
  get shadow() {
    return this.monster.rules.shadow * this.scale
  }

  // Seconds until it can attack, from the end of this on
  get rest() {
    return this.monster.rest
  }

  set rest(rest: number) {
    if (this.isOn) this.monster.rest = rest
  }

  // The frame it shows, when a script has chosen one
  get frame() {
    const { kind, direction } = this.monster
    return this.picture && frameAlong(kind, this.picture[0], direction, this.picture[1])
  }

  // The same to paint from or to leave behind; one that only breathes gives its first
  get still(): Still {
    const { kind, direction } = this.monster
    return {
      sheet: MONSTER_SHEETS[kind],
      frame: this.frame ?? frameAlong(kind, 'idle', direction, 0),
    }
  }

  // How it stands just now, for a picture that goes with it
  get stance() {
    const { x, y, lift, aside, sx, sy, turn, scale } = this
    return { x, y, height: lift, aside, sx, sy, turn, scale }
  }

  // Still, so far through an animation
  pose(animation: string, share = 0) {
    this.playing = undefined
    this.picture = [animation, share]
  }

  // The same by the number of the picture
  poseAt(animation: string, picture: number) {
    this.pose(animation, shareOf(this.monster.kind, animation, picture))
  }

  // An animation or a part of it in so many seconds, once or round and round
  play(animation: string, seconds: number, { from = 0, to = 1, isRound = false } = {}) {
    this.playing = { animation, seconds, from, to, isRound, time: 0 }
    this.picture = [animation, from]
  }

  // Breathes, as when nothing is asked of it
  idle() {
    this.playing = undefined
    this.picture = undefined
    this.monster.isWalking = false
  }

  face(point: Point) {
    this.facing = this.monster.directionFor(offset(this, point))
  }

  // Goes there where its body fits; tells whether it did
  stepTo(to: Point) {
    return this.isOn && this.monster.stepTo(to, this.act.walk)
  }

  // For the steps of a phase: takes it so many cells that way in all, or back below zero, as far as it fits
  stride(way: Point, cells: number, ease: Ease = 'out') {
    let gone = 0
    return (share: number) => {
      const next = cells * easeOf(ease)(share)
      this.stepTo(along(this, way, next - gone))
      gone = next
    }
  }

  // On its feet that way, so many cells a second; tells whether it could
  tread(way: Point, speed: number) {
    const isFree = this.stepTo(along(this, way, speed * this.act.dt))
    this.direction = this.monster.directionFor(way)
    this.poseWalk(speed)
    return isFree
  }

  // To the hero the way the game leads its monsters, round what stands between them; tells whether there is one
  follow(speed: number) {
    const { monster, act } = this
    const { hero, walk, dt, fight } = act
    const way = this.isOn && monster.wayTo(hero, fight.isSeen(monster), walk, fight.ways)
    if (!way) return false
    monster.heed(dt, true)
    monster.move(dt, { x: way.x * speed, y: way.y * speed }, speed, walk, hero)
    this.poseWalk(speed)
    return true
  }

  private poseWalk(speed: number) {
    const { kind, rules } = this.monster
    this.gait += (speed * this.act.dt) / rules.speed
    const [, count] = MONSTER_SHEETS[kind].meta.anims.walk ?? [0, 1]
    this.pose('walk', ((this.gait * rules.treads) / count) % 1)
  }

  update(dt: number) {
    const { playing } = this
    if (!playing) return
    const { animation, seconds, from, to, isRound } = playing
    playing.time += dt
    const through = playing.time / seconds
    this.picture = [animation, mix(from, to, isRound ? through % 1 : Math.min(1, through))]
  }
}
