import { sparks } from '../../art/bursts'
import {
  along,
  angleOf,
  clamp,
  directionOf,
  distance,
  EIGHTH,
  nearest,
  pointOf,
  stepAt,
  toScreen,
  towards,
  turnTo,
  type Point,
} from '../../iso'
import type { Act } from '../../rules/act'
import type { Actor } from '../../rules/actor'
import { wayTowards } from '../../world/grid'
import { seek, stepTowards } from './flank'
import { afterImage, isHidden } from './knights'
import { stanceOf } from './stances'

// How the two come to stand on either side of the hero

// Cells from the middle between them: where they stand, the least that is good, and how far of that they slide in the end
const FLANK = 2.5
const ROOM = 1.9
const SLIDE = 0.3
// The eight sides, and what speaks against each: above and below him on the screen they hide him or one another
const SIDES = [0, 1.6, 0, 0, 0, 1.6, 0, 0].map((ill, turn) => ({
  angle: turn * EIGHTH,
  ill,
}))
// Cells the middle may give way where something is in theirs
const GIVES = [0.3, 0.6, 0.9]
// Cells a second one runs, at least and at most
const PACE = [4, 9.5] as const
// Cells between two sparks of his heels
const TREAD = 0.36
// Radians he goes round the hero at a time, and the cells he keeps from him
const ROUND = 0.9
const BESIDE = 0.62

// Where one stands, seen from the middle
export interface Post {
  angle: number
  way: Point
  far: number
  ill: number
}

export interface Stand {
  middle: Point
  posts: readonly Post[]
  ill: number
}

// What he still has before him: where he heads for now, the cells to his post, and those of the way there round the hero
interface Leg {
  goal: Point
  away: number
  path: number
}

// Where to stand round him who is or will be there: on two opposite sides with room for a man, before and behind one who walks. now: where they are heading already; time: seconds they have run
export function standRound(
  act: Act,
  knights: readonly Actor[],
  aim: Point,
  now: Stand | undefined,
  time: number
): Stand {
  const { boss, hero } = act
  const isPair = knights.length > 1
  const postsAt = (middle: Point) =>
    SIDES.map(({ angle, ill }): Post => {
      const way = stepAt(angle)
      const { far, ...end } = act.ray(middle, way, ill ? FLANK + 0.4 : FLANK, boss.radius)
      const faults = [
        6 * Math.max(0, ROOM - far),
        3 * Math.max(0, 1.2 - distance(end, hero)),
        // He would stand in him
        distance(end, hero) < 0.7 ? 20 : 0,
        isHidden(act, end, [0.9, 1.5]) ? 0.8 : 0,
      ]
      return { angle, way, far, ill: faults.reduce((sum, fault) => sum + fault, ill) }
    })
  // The longer they run, the more the way there counts, and they keep to where they are heading
  const own = knights.map((knight) => angleOf(aim, knight))
  const wayTo = ({ angle }: Post, i: number) => {
    const turn = Math.abs(turnTo(own[i] ?? angle, angle))
    const isKept = now?.posts[i]?.angle === angle
    return (isPair ? Math.max(0.15, time - 0.7) : 1.5) * turn - (isKept ? 1 : 0)
  }
  const standAt = (middle: Point, moved = 0) => {
    const posts = postsAt(middle)
    const illOf = (both: readonly Post[], apart: number) =>
      both.reduce((sum, post, i) => sum + post.ill + wayTo(post, i), 2 * moved - apart)
    const stands = posts.flatMap((post): Stand[] => {
      if (!isPair) return [{ middle, posts: [post], ill: illOf([post], 0) }]
      return posts.flatMap((other) => {
        const between = Math.abs(turnTo(post.angle, other.angle))
        if (between <= 2) return []
        const apart = 4 * between + Math.abs(act.heroGoes(post.way))
        return [{ middle, posts: [post, other], ill: illOf([post, other], apart) }]
      })
    })
    return nearest(stands, ({ ill }) => ill) ?? { middle, posts: [], ill: Infinity }
  }
  const here = standAt(pointOf(aim))
  if (here.posts.every(({ far }) => far >= ROOM)) return here
  const moved = GIVES.flatMap((far) =>
    SIDES.map(({ angle }) => standAt(along(aim, stepAt(angle), far), far))
  )
  return nearest([here, ...moved], ({ ill }) => ill) ?? here
}

// One of them on his way to his post
export class Runner {
  private last: Point
  private isRunning = false
  // Something stood in his way round the hero: from then on he goes the shortest one
  private isBarred = false

  constructor(
    private readonly act: Act,
    readonly body: Actor,
    private readonly mate: Actor | undefined
  ) {
    this.last = pointOf(body)
  }

  legTo(middle: Point, { angle, way, far }: Post): Leg {
    const { act, body } = this
    const spot = along(middle, way, far - SLIDE)
    const turn = turnTo(angleOf(middle, body), angle)
    const next = along(middle, stepAt(angle - turn + ROUND * Math.sign(turn)), far)
    const isRound = Math.abs(turn) > ROUND
    this.isBarred ||= isRound && wayTowards(act.walk, body, next, body.radius).isStopped
    return {
      goal: isRound && !this.isBarred ? next : spot,
      away: distance(body, spot),
      path: Math.hypot(turn * far, distance(body, middle) - far),
    }
  }

  // On to his post, so as to be there in so many seconds; who is there first, or finds no way, waits for the other
  goOn({ goal, away, path }: Leg, middle: Point, seconds: number) {
    const { act, body, mate } = this
    const isThere = away <= (this.isRunning ? 0.06 : 0.3)
    const berth = Math.min(BESIDE, distance(goal, act.hero))
    // Round the other one if he can, else on as if he were not there
    const wayPast = (other?: Actor) => seek(act, body, [goal], other, berth).goal
    const next = isThere ? undefined : (wayPast(mate) ?? wayPast())
    if (!next) return this.drawBack(middle)
    this.run(next, clamp(path / Math.max(0.05, seconds), ...PACE) * act.dt)
  }

  // He turns to the middle, his weapon drawn back
  drawBack(middle: Point) {
    const { body } = this
    this.isRunning = false
    body.face(middle)
    body.turn = 0
    body.poseAt(...stanceOf(body).coil)
  }

  // So many cells of a run, bent forward, his heels striking sparks
  private run(goal: Point, far: number) {
    const { act, body } = this
    if (!this.isRunning) body.play('walk', 0.38, { isRound: true })
    this.isRunning = true
    const ahead = towards(body, goal)
    Object.assign(body, { direction: directionOf(ahead), turn: 0.011 * toScreen(ahead).x })
    const step = Math.min(far, distance(body, goal))
    stepTowards(body, goal, (way) => body.stepTo(along(body, way, step)))
    if (distance(this.last, body) < TREAD) return
    afterImage(act, body)
    act.show.burst(sparks(2, [18, 70], 45), this.last, 2)
    this.last = pointOf(body)
  }
}
