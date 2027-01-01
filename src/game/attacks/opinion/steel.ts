import { dueIn, sparks, within } from '../../art/bursts'
import { FIRE, INK, SMOKE, STEEL } from '../../art/palette'
import { along, distance, seenAngle, stepAt, toScreen, towards, type Point } from '../../iso'
import type { Act } from '../../rules/act'
import type { Thing } from '../../rules/things'
import { isBehind, isSafe, type Meeting } from './meeting'

// The burning steel that flies off the white axe

// Times a common blow, and the cells it throws one
const HARM = 2.8
const THROWS = 0.8
// Cells a second its front goes out at
const FRONT = 15
// How many pieces fly, and radians beside a shadow into which none is sent, so that none seems to fly through a knight
const PIECES = 19
const SEAM = 0.34
// Seconds until a piece on the floor is a step colder
const COOLS = 0.35

// In the air, thin and great, and a great piece on the floor, from hot to cold
const thinPicture = (act: Act) =>
  act.picture('thin', 26, 2, (px) =>
    px
      .line(0, 0, 9, 0, FIRE[1])
      .line(8, 0, 14, 0, FIRE[2], 2)
      .line(14, 0, 23, 0, FIRE[3], 2)
      .line(18, 0, 25, 0, STEEL[3])
  )
const greatPicture = (act: Act) =>
  act.picture('great', 30, 9, (px) =>
    px
      .line(0, 4, 9, 4, FIRE[0])
      .polygon(
        [
          [5, 4],
          [11, 2],
          [14, 3],
          [18, 1],
          [28, 5],
          [21, 7],
          [17, 6],
          [13, 7],
          [11, 5],
        ],
        FIRE[1]
      )
      .polygon(
        [
          [12, 4],
          [18, 2],
          [27, 5],
          [20, 6],
        ],
        FIRE[3]
      )
      .line(16, 4, 27, 5, STEEL[3])
      .outline(FIRE[0])
  )
const fallenPictures = (act: Act) =>
  [FIRE[2], FIRE[1], FIRE[0], SMOKE[1]].map((tone, i) =>
    act.picture(`fallen-${i}`, 12, 3, (px) =>
      px.line(3, 2, 11, 2, INK).line(0, 1, 10, 1, tone).line(4, 0, 8, 0, tone)
    )
  )

// It has met something: a great piece drops there and cools
function fall(act: Act, { posts }: Meeting, steel: Thing, isGreat: boolean) {
  act.show.burst(sparks(isGreat ? 9 : 3, [20, isGreat ? 150 : 90], 40), steel, steel.height)
  // Behind a knight it would stand on his helmet like a plume
  const isPlume = posts.some((post) => {
    const crown = toScreen(along(post, { x: -1, y: -1 }, 1.4))
    return distance(toScreen(steel), crown) < 34
  })
  if (!isGreat || isPlume || act.isOver) return steel.remove()
  act.show.play('tink')
  const looks = fallenPictures(act)
  Object.assign(steel, {
    age: 0,
    life: 1.8,
    fade: 0.4,
    gravity: 380,
    drag: 9,
    rise: 0,
    turn: 0,
    onWall: undefined,
    onLand: undefined,
    each: (thing: Thing) => {
      thing.art = looks[Math.min(3, Math.floor(thing.age / COOLS))] ?? thing.art
    },
  })
}

function fling(act: Act, place: Meeting, way: Point, isGreat: boolean) {
  const speed = isGreat ? within([14, 16]) : within([11, 19])
  const rise = within([-14, 16])
  const land = (steel: Thing) => fall(act, place, steel, isGreat)
  act.put(isGreat ? greatPicture(act) : thinPicture(act), {
    ...along(place.light, way, within([0.6, 1])),
    height: within([8, 24]),
    origin: [0.8, 0.5],
    layer: 'shot',
    isLit: false,
    walls: 0.05,
    life: 0.7,
    vx: way.x * speed,
    vy: way.y * speed,
    rise,
    gravity: 1,
    turn: seenAngle(way, speed, rise),
    sx: isGreat ? 1 : within([0.6, 1.2]),
    onWall: land,
    onLand: land,
    each: isGreat
      ? (steel, dt) => act.show.burst(sparks(dueIn(dt, 60), [20, 30], 10), steel, steel.height)
      : undefined,
  })
}

// One is always for him: on the straight line to him as far out as the front, it strikes him unless something is between
function hunt(act: Act, place: Meeting) {
  const { hero, show } = act
  const { light } = place
  let front = 0.6
  act.put(greatPicture(act), {
    origin: [0.8, 0.5],
    height: 14,
    layer: 'shot',
    isLit: false,
    each: (steel, dt) => {
      // It still fades then
      if (act.isOver) return true
      const [way, far] = [towards(light, hero), distance(light, hero)]
      const isSpared = isSafe(act, place)
      front += FRONT * dt
      Object.assign(steel, along(light, way, Math.min(front, far)), {
        isVisible: !isSpared,
        turn: seenAngle(way),
      })
      if (front < far - 0.3 || isSpared) return front > far
      show.burst(sparks(14, [20, 160], 40), steel, steel.height)
      if (act.harm(HARM, 'sure')) act.throwHero(way, THROWS, { speed: 9, hop: 8 })
      return true
    },
  })
}

// Flat over the floor to every side but behind their backs, until something stops it
export function scour(act: Act, place: Meeting) {
  const { light } = place
  hunt(act, place)
  const isOpen = (way: Point) =>
    !isBehind(place, along(light, way, 1), SEAM) && !act.ray(light, way, 1.2, 0.05).isStopped
  const ways = Array.from({ length: 96 }, (_, i) =>
    stepAt((i * Math.PI) / 48 + within([0, 0.06]))
  ).filter(isOpen)
  // As evenly as the floor is open for a bit, every fourth a great one
  for (let i = 0; i < PIECES; i++) {
    const way = ways[Math.floor(((i + 0.5) * ways.length) / PIECES)]
    if (way) fling(act, place, way, i % 4 === 2)
  }
}
