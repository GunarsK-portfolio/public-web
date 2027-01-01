import { oneOf, scatterOf } from '../../art/bursts'
import { flyOn, SPAT, type Jet } from '../../art/flames'
import { BANE } from '../../art/palette'
import type { Picture } from '../../art/pictures'
import {
  along,
  clamp,
  directionTo,
  distance,
  mix,
  ORIGIN,
  pixelsFrom,
  pointOf,
  stepAt,
  TURN,
  wayOf,
  type Point,
} from '../../iso'
import type { Act, Script, Special } from '../../rules/act'
import type { Fight } from '../../rules/fight'
import type { Monster } from '../../rules/monster'
import { canStand, hasClearWay, wayTowards } from '../../world/grid'
import { onLand, strew } from '../debris'
import { baneSparks, kindle, mouthAt, roar } from './head'
import { flyTo, standBefore } from './wings'

// Seconds: it springs back, roars, draws breath, breathes out while its head goes from one side to the other and back, and shuts its jaws
const TIMES = { springs: 0.5, roars: 0.7, draws: 0.3, breathes: 1.4, shuts: 0.16 }
const SPRING = { rises: 0.2, lands: 0.25, high: 22 }
// Cells from the middle of its body: how near and how far he may be, how far off it would rather have him, and how far the fire gets
const NEAR = 4.2
const MOST = 8
const BEST = [5, 4.2] as const
const FAR = 8.5
// The pictures of its breath: drawing it, and from the one side to the other
const DRAWS = [0, 1] as const
const SIDES = [2, 5] as const
// Next to a common blow, every so many seconds he is in it
const HARM = { share: 0.36, every: 0.34 }
// Cells a second the fire sets off at; it finds him this far beside its middle, and so much further with each cell of its way
const PUFF = { speed: mix(...SPAT.speed, 0.5), radius: 0.22, spreads: 0.22 }
// The light of it, where it is so many cells from the mouth, and the seconds that takes to come and to go
const LIT = { at: [2, 3.5, 5], radius: 3.5, power: 0.6, takes: 0.2, pool: 2.2 }
// Seconds between two gusts of it that one hears
const ROARS = 0.28
// The floor it blackens once it is down, so many cells from the mouth: seconds between two marks, those they glow and those they stay, and the ones there are to choose from
const BURNS = { from: 2.4, every: 0.12, glows: 1.6, stays: 7, fades: 2, looks: [0, 1, 2, 3] }

const scatter = scatterOf(12.9, 78.2, 43758.5)

// Some of the fire on its way, as the rules know it: where flames are seen, it burns
interface Puff extends Point {
  // Where it set off
  from: Point
  // Cells a second
  way: Point
  age: number
}
// Cells it has gone
const goneBy = (puff: Puff) => distance(puff.from, puff)

// Where it breathes from: here if he is straight before its jaws, or the nearest place from which he is
function standFor(fight: Fight, boss: Monster) {
  const { hero } = fight
  const direction = directionTo(boss, hero)
  const far = distance(boss, hero)
  if (far > NEAR && far < MOST && direction !== boss.rules.shuns)
    return { ...pointOf(boss), direction }
  return standBefore(fight, boss, BEST[0]) ?? standBefore(fight, boss, BEST[1])
}

// Burnt floor, at first with a little of the fire still in it
const burntPicture = (act: Act, look: number, isHot: boolean): Picture =>
  act.floorPicture(`burnt-${look}-${isHot}`, 2, (pen) => {
    const dot = (i: number, far: number, size: number, colour: string) => {
      const { x, y } = along({ x: 1, y: 1 }, stepAt(scatter(i, look + 1) * TURN), far)
      pen.fillStyle = colour
      pen.fillRect(x - size / 2, y - size / 2, size, size)
    }
    for (let i = 0; i < 90; i++) {
      const far = Math.sqrt(scatter(look + 1, i)) * 0.85
      dot(i, far, 0.29 - 0.24 * far, far > 0.55 ? '#1b1712' : '#0d0b0c')
    }
    if (!isHot) return
    for (let i = 90; i < 106; i++)
      dot(i, scatter(look + 1, i) * 0.6, 0.07, BANE[1 + (i % 3)] ?? BANE[1])
  })

// One breath, from the first light in its throat until the last of its fire is out
class Fire {
  private puffs: Puff[] = []
  private isBreathing = true
  // When the floor may be marked again
  private marksAt = 0

  constructor(private readonly act: Act) {}

  *run(): Script {
    const { act } = this
    const { boss, show } = act
    for (const look of BURNS.looks)
      act.prepare(burntPicture(act, look, true), burntPicture(act, look, false))
    yield* this.drawBreath()

    // From the side he is not on, over him and back
    const [one, other] = SIDES
    const [from, to] = act.heroOff(wayOf(boss.direction)) > 0 ? [other, one] : [one, other]
    boss.poseAt('breath', from)
    const jet = act.jet(this.mouthIn(from))
    show.play('boom')
    let gusts = 0
    act.go(this.burn())
    yield* act.phase(TIMES.breathes, (share) => {
      const picture = mix(from, to, 1 - Math.abs(1 - 2 * share))
      Object.assign(jet, this.mouthIn(picture))
      boss.poseAt('breath', Math.round(picture))
      boss.aside = act.tremor()
      const at = pointOf(jet)
      const way = along(ORIGIN, stepAt(jet.angle), PUFF.speed)
      this.puffs.push({ ...at, from: at, way, age: 0 })
      if (share * TIMES.breathes < gusts * ROARS) return
      gusts++
      show.play('fire')
      show.shake(ROARS, 1)
    })
    this.isBreathing = false
    act.shut(jet)
    boss.aside = 0
    yield* act.phase(TIMES.shuts, () => boss.poseAt('breath', DRAWS[0]))
  }

  // Its head goes up, and the light in its throat grows
  private *drawBreath(): Script {
    const { act } = this
    const { boss, show } = act
    show.play('ward')
    act.dark(0.4, TIMES.draws)
    let picture: number = DRAWS[0]
    boss.poseAt('breath', picture)
    const light = kindle(act, (age) => {
      const mouth = mouthAt(boss, picture)
      const { x, y } = pixelsFrom(boss, mouth)
      return { x, y: y - mouth.height, scale: 0.2 + 3 * age }
    })
    yield* act.phase(TIMES.draws, (share) => {
      picture = share < 0.4 ? DRAWS[0] : DRAWS[1]
      boss.poseAt('breath', picture)
    })
    light.remove()
  }

  // Its mouth in that picture, or before the wall that stands between it and the body
  private mouthIn(picture: number): Jet {
    const { boss, overhead } = this.act
    const mouth = mouthAt(boss, picture)
    const { x, y } = wayTowards(overhead, boss, mouth)
    return { ...mouth, x, y }
  }

  // As the flames go: slower and slower, up to a wall. He burns in them, and they light the room
  private *burn(): Script {
    const { act } = this
    const { hero, boss, overhead } = act
    const lights = LIT.at.map((far) => ({
      far,
      level: 0,
      lamp: act.lamp({ ...pointOf(boss), radius: LIT.radius, power: 0 }),
      pool: act.pool('glowGreen', { ...pointOf(boss), isBright: true, alpha: 0 }),
    }))
    do {
      yield
      for (const puff of this.puffs) {
        puff.age += act.dt
        flyOn(puff, act.dt)
      }
      this.puffs = this.puffs.filter(
        (puff) =>
          puff.age < SPAT.life[1] && distance(puff, boss) < FAR && canStand(overhead, puff, 0)
      )
      const isIn = this.puffs.some(
        (puff) =>
          act.hits(puff, PUFF.radius + PUFF.spreads * goneBy(puff)) &&
          hasClearWay(overhead, puff.from, hero, 0)
      )
      hero.tint = isIn ? '#b8ffa0' : undefined
      if (isIn) act.harm(HARM.share, 'sure', 'breath', HARM.every)
      for (const light of lights) {
        const { far, lamp, pool } = light
        // The newest of it that has got so far, and not much further
        const puff = this.puffs.filter((one) => Math.floor(goneBy(one) - far) === 0).at(-1)
        const at = puff && pointOf(puff)
        light.level = clamp(light.level + (at ? act.dt : -act.dt) / LIT.takes, 0, 1)
        Object.assign(lamp, at, { power: light.level * (LIT.power + act.sway(0.08, 31 + far)) })
        pool.alpha = 0.5 * light.level
        if (at) act.movePool(pool, at, LIT.pool)
      }
      this.scorch()
    } while (this.isBreathing || this.puffs.length || lights.some(({ level }) => level))
  }

  // Where it has come down to the floor, that is black for a while
  private scorch() {
    const { act } = this
    const down = this.puffs.filter((puff) => goneBy(puff) > BURNS.from)
    if (!down.length || act.time < this.marksAt) return
    this.marksAt = act.time + BURNS.every
    const at = pointOf(oneOf(down))
    if (!act.isOpen(at)) return
    const look = oneOf(BURNS.looks)
    const burnt = (isHot: boolean) => onLand(act, burntPicture(act, look, isHot), at, 1)
    act.lay(burnt(true), {
      ...at,
      life: BURNS.stays,
      fade: BURNS.fades,
      z: look,
      each: (mark) => {
        if (mark.age > BURNS.glows) mark.art = burnt(false)
      },
    })
    strew(act, baneSparks(BANE.slice(1, 4), 3, [10, 50], 40), at, 3)
  }
}

// The breath: it springs back from him, roars, draws breath and sweeps the room with green fire, which stops at walls. One runs round to its side, or in under its neck
export const BREATH: Special = {
  name: 'breath',
  isFor: (fight, boss) => distance(boss, fight.hero) < 9 && standFor(fight, boss) !== undefined,
  *run(act) {
    const { boss, hero, fight } = act
    const to = standFor(fight, boss.monster)
    if (to && distance(to, boss) > 0.3) yield* flyTo(act, to, TIMES.springs, SPRING)
    yield* roar(act, TIMES.roars)
    boss.face(hero)
    yield* new Fire(act).run()
  },
}
