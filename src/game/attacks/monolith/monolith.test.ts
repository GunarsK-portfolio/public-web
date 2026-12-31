import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ENDLESS, keyOf, lay, put, show, startBosses, STEP } from '../../../__tests__/fight'
import { found } from '../../../__tests__/found'
import { penFor } from '../../../__tests__/pen'
import { colourOf, tintOf } from '../../art/palette'
import type { Copy, Pen, Picture } from '../../art/pictures'
import { Px } from '../../art/px'
import { frameOf, stillOf } from '../../art/sheets'
import { distance, EIGHTH, pixelAt, stepAt, toWorld, type Point } from '../../iso'
import type { Attack } from '../../rules/act'
import { Moves } from '../../rules/stage'
import { isPicture } from '../../rules/things'
import { canStand } from '../../world/grid'
import { cellIndexAt, isLand, WATER, type Level, type Spawn } from '../../world/level'
import { GROUNDS } from '../debris'
import { ATTACKS } from '.'
import { BENEATH } from './beneath'
import { Ground } from './ground'
import { RIFT } from './rift'
import { SCYTHES } from './scythes'
import { TRIO } from './trio'

const LONGEST = 8
// Seconds until the ground gives, and that the golem holds it open from then on
const GIVES = 1.72
const HOLDS = 1.5
const LEFT: Point = { x: -1, y: 0 }

// The keeper of the lair at that point of the hall, and he to the left of it, who stands still
function golemAt(x: number, y: number, ...others: Spawn[]) {
  const game = startBosses({ ...put('monolith', 14, 6), isFinal: true }, ...others)
  Object.assign(game.boss, { x, y })
  return game
}
type Game = ReturnType<typeof golemAt>
const begin = ({ fight, boss }: Game, attack: Attack) =>
  fight.stage.begin(boss, attack, attack === BENEATH || attack === RIFT)

// A lectern to read at
function putLectern({ hall }: Game, x: number, y: number) {
  const lectern = { kind: 'lectern', content: 'about', blocks: true, x, y } as const
  hall.objects.push(lectern)
  hall.blocked[cellIndexAt(hall, lectern)] = 1
}

// Every canvas is grey all over
const getImageData = (_x: number, _y: number, width: number, height: number) => ({
  data: new Uint8ClampedArray(width * height * 4).fill(200),
})
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement
  ) {
    return penFor(this, { getImageData })
  })
})
// The pixels a picture ends with, and how often another was drawn on it
function paint({ width, height, paint }: Picture) {
  let pixels = new Uint32Array()
  const drawImage = vi.fn()
  const putImageData = ({ data }: ImageData) => (pixels = new Uint32Array(data.buffer))
  const pen: Pen = penFor(document.createElement('canvas'), {
    getImageData,
    putImageData,
    drawImage,
  })
  const copy: Copy = () => pen
  paint(new Px(width, height, pen), pen, copy)
  return { pixels, drawn: drawImage.mock.calls.length }
}
const isOnLand = (level: Level, { x, y }: Point) => isLand(level, Math.floor(x), Math.floor(y))
// The sparks and crumbs that came up where there is no floor or he sees none, but for those off a body in the air
const strewnOff = ({ hall, fight }: Game) =>
  show.burst.mock.calls.filter(([kind, at, height]) => {
    const isOnFloor = isOnLand(hall, at as Point) && fight.isSeen(at as Point)
    return typeof kind !== 'string' && height < 9 && !isOnFloor
  })
// Those there now with such a picture, and the first of these pictures
const thingsOf = ({ fight }: Game, name: string) =>
  fight.stage.things.filter((thing) => keyOf(thing).includes(`/${name}`))
const pictureOf = (game: Game, name: string) => thingsOf(game, name)[0]?.art as Picture

describe('monolith beneath', () => {
  it.each([
    ['in the open', () => false],
    ['beside a wall', ({ y }: Point) => y < 6],
    ['behind a pillar', ({ x, y }: Point) => y < 6 || x < 10 || (x === 12 && y === 8)],
  ])('throws him clear of its pit %s, whether it hurts him or not', (_, isRock) => {
    for (const isHurt of [true, false]) {
      const game = golemAt(14.5, 8.5)
      const { hall, hero, boss, fight, play } = game
      lay(hall, null, isRock)
      vi.spyOn(fight, 'hurt').mockReturnValue(isHurt)
      begin(game, BENEATH)
      while (boss.actor) play(STEP)
      expect(distance(hero, boss)).toBeGreaterThan(2.5)
    }
  })

  it('cannot be hit while its pit hides most of it', () => {
    const game = golemAt(14.5, 6.5)
    const { boss, play } = game
    const depths: number[] = []
    begin(game, BENEATH)
    while (boss.actor) {
      play(STEP)
      if (boss.canBeHit) depths.push(boss.lift / boss.scale)
    }
    expect(Math.min(...depths)).toBe(-26)
  })

  it('takes him whom it kills out of its pit', () => {
    const game = golemAt(14.5, 8.5)
    const { run, hero, boss, fight, play } = game
    run.health = 1
    begin(game, BENEATH)
    while (fight.isHeroUp) play(STEP)
    play(0.4)
    expect(distance(hero, boss)).toBeCloseTo(1.6)
  })

  it('throws him through no wall', () => {
    const game = golemAt(10.5, 4.8)
    const { hall, hero, boss, play } = game
    const him = { x: 10.5, y: 2.5 }
    // It has no room where he is, and comes up again where it went down
    lay(hall, null, ({ y }) => y === 1 || y === 3)
    hero.moveTo(him)
    const thrown = vi.spyOn(hero, 'throw')
    begin(game, BENEATH)
    play(LONGEST)
    expect(boss).toMatchObject({ x: 10.5, y: 4.8 })
    expect(thrown).not.toHaveBeenCalled()
  })

  it('puts its fire out as it falls', () => {
    const game = golemAt(14.5, 6.5)
    const { boss, play } = game
    begin(game, BENEATH)
    const isWhiteHot = () => thingsOf(game, 'pit-0').length > 0
    play(1.5)
    expect(isWhiteHot()).toBe(false)
    while (!isWhiteHot()) play(STEP)
    boss.enter('dead')
    play(0.35)
    expect(isWhiteHot()).toBe(false)
  })

  it('finds him who turns to and fro all the time', () => {
    const game = golemAt(14.5, 6.5)
    const { boss, play } = game
    begin(game, BENEATH)
    let under = 0
    for (let step = 0; step < 300; step++) {
      play(STEP, { x: 0, y: step % 2 ? 1 : -1 })
      if (boss.actor?.isOutOfReach) under += STEP
    }
    expect(under).toBeLessThan(5)
  })

  it('has the cracks round its pit painted before that bursts', () => {
    const game = golemAt(14.5, 8.5)
    begin(game, BENEATH)
    while (!thingsOf(game, 'cracks').length) game.play(STEP)
    const shown = thingsOf(game, 'cracks').map(({ art }) => (isPicture(art) ? art.key : ''))
    const late = shown.filter((key) => !game.fight.stage.awaited.has(key))
    // They cool a little in the first step
    expect(late.length).toBeLessThan(shown.length / 3)
  })

  // One alone, that glows for a second
  const pit = { x: 7.5, y: 6.5 }
  const burst = (game: Game) =>
    begin(game, {
      name: 'pit',
      *run(act) {
        new Ground(act).burst(pit, game.hero)
        yield 1
      },
    })

  it('holds him at the rim of a pit that glows, and takes a helper out of it', () => {
    const game = golemAt(16.5, 6.5, put('zombie', 7, 7))
    const { hero, fight, play } = game
    burst(game)
    const fars = Array.from({ length: 30 }, () => {
      play(STEP, LEFT)
      return distance(pit, hero)
    })
    expect(Math.max(...fars.slice(16))).toBeCloseTo(1.6)
    expect(Math.min(...fars)).toBeCloseTo(1.6)
    expect(distance(pit, fight.monsters[1] ?? pit)).toBeGreaterThan(1.5)
  })

  it('takes both out of it along a wall that is in their way', () => {
    const game = golemAt(16.5, 6.5, put('zombie', 7, 5))
    const { hall, hero, fight, play } = game
    lay(hall, null, ({ y }) => y < 5)
    hero.moveTo({ x: 7.5, y: 5.4 })
    burst(game)
    play(0.4)
    expect(distance(pit, hero)).toBeCloseTo(1.6)
    expect(distance(pit, fight.monsters[1] ?? pit)).toBeGreaterThan(1.5)
  })
})

describe('monolith rift', () => {
  it('leaves water and what grows in it as they are', () => {
    const game = golemAt(14.5, 6.3)
    const { hall, hero, play } = game
    lay(hall, WATER, ({ y }) => y < 6)
    hero.moveTo({ x: 8.5, y: 6.3 })
    const reeds = [9, 10, 11, 12].map((x) => ({ kind: 'reeds', x, y: 5 }) as const)
    hall.objects.push(...reeds)
    begin(game, RIFT)
    play(GIVES)
    const land = hall.floor.filter((kind) => kind !== WATER).length
    expect(paint(pictureOf(game, 'chasm')).drawn).toBe(land)
    // Of its two blades one stands in the water
    const heaps = thingsOf(game, 'heap').map((heap) => [heap.isVisible, isOnLand(hall, heap)])
    expect(heaps.filter(([isVisible]) => isVisible)).toHaveLength(2)
    expect(heaps.every(([isVisible, isDry]) => isVisible === isDry)).toBe(true)
    play(LONGEST)
    expect(hall.objects).toEqual(reeds)
    expect(reeds.map((at) => hall.blocked[cellIndexAt(hall, at)])).toEqual([1, 1, 1, 1])
    expect(strewnOff(game)).toEqual([])
  })

  it('paints none of the cracks at its blades at its other end', () => {
    const game = golemAt(3.5, 11.5)
    game.hero.moveTo({ x: 10.5, y: 4.5 })
    begin(game, RIFT)
    game.play(GIVES + 0.3)
    const picture = pictureOf(game, 'chasm')
    const { pixels } = paint(picture)
    // From a cell and a half beyond its end on, which is where the picture ends too
    const beyond = pixels.filter((_, i) => i % picture.width >= 345)
    expect(pixels.some((pixel) => pixel)).toBe(true)
    expect(beyond.every((pixel) => !pixel)).toBe(true)
  })

  it('ends before what stands beside it, whatever that holds', () => {
    const game = golemAt(17.5, 6.5)
    for (const y of [5, 7]) putLectern(game, 12, y)
    game.hero.moveTo({ x: 14.5, y: 6.5 })
    begin(game, RIFT)
    game.play(GIVES + 0.5)
    const flames = thingsOf(game, 'flame').map(({ x }) => x)
    expect(flames.length).toBeGreaterThan(0)
    expect(Math.min(...flames)).toBeGreaterThan(12.5)
  })

  it.each([
    ['something stands between them', (game: Game) => putLectern(game, 12, 6)],
    ['something stands beside its way', (game: Game) => putLectern(game, 12, 5)],
    [
      'he stands at a wall that the crack ends before',
      ({ hall, hero }: Game) => {
        lay(hall, null, ({ x }) => x > 17)
        hero.moveTo({ x: 17.7, y: 6.5 })
      },
    ],
    [
      'there is room for no more than a hole before him',
      (game: Game) => {
        for (const y of [5, 7]) putLectern(game, 12, y)
        game.hero.moveTo({ x: 13, y: 6.5 })
      },
    ],
  ])('waits while %s', (_, change) => {
    const game = golemAt(14.5, 6.5)
    const { fight, boss } = game
    expect(RIFT.isFor?.(fight, boss)).toBe(true)
    change(game)
    expect(RIFT.isFor?.(fight, boss)).toBe(false)
  })

  it('runs where it could last get to him who has gone behind something', () => {
    const game = golemAt(14.5, 6.5)
    putLectern(game, 12, 3)
    begin(game, RIFT)
    game.play(GIVES + 0.5, { x: 0, y: -1 })
    expect(Math.min(...thingsOf(game, 'flame').map(({ x }) => x))).toBeLessThan(8)
  })

  it('turns after him and never back, though of two ways each is the better by turns', () => {
    const game = golemAt(14.5, 6.5)
    putLectern(game, 10, 6)
    game.hero.moveTo({ x: 12.5, y: 7.5 })
    begin(game, RIFT)
    const looks: number[] = []
    for (let time = 0; time < 0.6; time += STEP) {
      game.play(STEP, stepAt(-EIGHTH))
      if (looks.at(-1) !== game.boss.direction) looks.push(game.boss.direction)
    }
    expect(looks.length).toBeGreaterThan(1)
    expect(new Set(looks).size).toBe(looks.length)
  })

  it.each([2, 3])('lets him run down a passage of %i cells once it has struck him', (wide) => {
    for (let off = 0.3; off < wide - 0.3; off += 0.2) {
      const game = golemAt(15.5, 5 + wide / 2)
      const { hall, hero, play, run } = game
      lay(hall, null, ({ y }) => y < 5 || y >= 5 + wide)
      hero.moveTo({ x: 10.5, y: 5 + off })
      begin(game, RIFT)
      play(GIVES + 0.5)
      expect(run.health).toBeLessThan(ENDLESS)
      const { x, y } = hero
      hero.goTo({ x: 1.5, y })
      play(1)
      expect(x - hero.x).toBeGreaterThan(2)
    }
  })

  it('burns him once more who has no room beside it and stays there', () => {
    const game = golemAt(15.5, 6)
    const { hall, hero, play, run } = game
    lay(hall, null, ({ y }) => y < 5 || y > 6)
    hero.moveTo({ x: 10.5, y: 6 })
    begin(game, RIFT)
    play(GIVES + 0.5)
    const { health } = run
    expect(health).toBeLessThan(ENDLESS)
    play(HOLDS)
    expect(run.health).toBeLessThan(health)
  })

  it.each([
    ['in the open', () => false],
    ['beside a wall', ({ y }: Point) => y < 6],
  ])('lets no helper stand over the fire %s', (_, isRock) => {
    const game = golemAt(14.5, 6.9, put('zombie', 12, 6))
    lay(game.hall, null, isRock)
    game.hero.moveTo({ x: 8.5, y: 6.9 })
    begin(game, RIFT)
    game.play(GIVES + 0.4)
    const zombie = game.fight.monsters[1] ?? game.boss
    for (let time = 0.4; time < HOLDS; time += STEP) {
      expect(Math.abs(zombie.y - 6.9)).toBeGreaterThan(0.6)
      game.play(STEP)
    }
  })

  it('takes him whom it kills off the fire', () => {
    const game = golemAt(14.5, 6.5)
    game.run.health = 1
    begin(game, RIFT)
    game.play(GIVES + 0.5)
    expect(game.fight.isHeroUp).toBe(false)
    expect(Math.abs(game.hero.y - 6.5)).toBeGreaterThan(0.6)
  })

  it('shows no wound on him whom it did not hurt', () => {
    const game = golemAt(14.5, 6.5)
    vi.spyOn(game.fight, 'hurt').mockReturnValue(false)
    begin(game, RIFT)
    for (let time = 0; time < GIVES + HOLDS; time += STEP) {
      game.play(STEP)
      expect(game.hero.flash).toBe(0)
    }
    expect(game.fight.hurt).toHaveBeenCalled()
  })

  it('is seen as a whole, and its light goes with the golem that falls', () => {
    const game = golemAt(14.5, 6.5)
    const { fight, boss, play } = game
    begin(game, RIFT)
    play(GIVES + 0.8)
    expect(thingsOf(game, 'chasm')).toMatchObject([{ isSeen: true }])
    // At the golem's feet, where it shuts first
    const glow = fight.stage.things.find(({ art }) => art === 'glow')
    const before = glow?.alpha ?? 0
    boss.enter('dead')
    play(0.24)
    expect(glow?.alpha).toBeLessThan(0.85 * before)
  })
})

describe('monolith trio', () => {
  it('strikes through no wall', () => {
    const game = golemAt(14.1, 6)
    lay(game.hall, null, ({ x }) => x === 12)
    game.hero.moveTo({ x: 11.72, y: 6.5 })
    begin(game, TRIO)
    game.play(LONGEST)
    expect(game.run.health).toBe(ENDLESS)
  })

  it('takes the golem no nearer to the wall behind it than it walks', () => {
    const game = golemAt(10.5, 4.85)
    const { hall, hero, fight, boss, play } = game
    lay(hall, null, ({ y }) => y < 4)
    hero.moveTo({ x: 10.5, y: 5.95 })
    // So that the sweeps leave him where he is, nearer than the blade comes down
    vi.spyOn(fight, 'hurt').mockReturnValue(false)
    begin(game, TRIO)
    play(LONGEST)
    expect(canStand(fight.walk, boss, boss.radius)).toBe(true)
  })

  it('throws no embers out of water that its blade is stuck in', () => {
    const game = golemAt(12.4, 6.5)
    lay(game.hall, WATER, ({ x }) => x === 9 || x === 10)
    game.hero.moveTo({ x: 8.5, y: 6.5 })
    begin(game, TRIO)
    while (!thingsOf(game, 'pit').length) game.play(STEP)
    expect(thingsOf(game, 'pit').some((pit) => isOnLand(game.hall, pit))).toBe(false)
    game.play(1)
    expect(strewnOff(game)).toEqual([])
  })
})

describe('monolith killed', () => {
  it.each([
    ['holds the ground open', RIFT, 'dug-4', 4],
    ['climbs out of its pit', BENEATH, 'golem-die', 2],
  ])('as it %s falls on from the picture it is in', (_, attack, seen, picture) => {
    const game = golemAt(14.5, 6.5)
    const { boss, play } = game
    begin(game, attack)
    while (!thingsOf(game, seen).length) play(STEP)
    const { height } = found(thingsOf(game, seen)[0], 'its double')
    boss.enter('dead')
    const { kind, direction, time } = boss
    expect(frameOf(kind, 'die', direction, time)).toBe(
      stillOf(kind, 'die', direction, picture).frame
    )
    play(STEP)
    expect(height).toBeLessThan(-10)
    // It may just have thrown itself back
    expect(Math.abs(boss.lift - height)).toBeLessThan(6)
  })
})

describe('monolith scythes', () => {
  it('throws up four slabs, each as it is measured', () => {
    const game = golemAt(12.5, 6.5)
    begin(game, SCYTHES)
    while (thingsOf(game, 'slab').length < 4) game.play(STEP)
    // Till all of them stand as they will
    game.play(0.2)
    const slabs = thingsOf(game, 'slab').map(({ art }) => isPicture(art) && art.key)
    expect(new Set(slabs).size).toBe(4)
  })

  it('leave nothing of the arm in the air when it is killed in the blow', () => {
    const game = golemAt(12.5, 6.5)
    begin(game, SCYTHES)
    while (!thingsOf(game, 'blur').length) game.play(STEP)
    game.boss.enter('dead')
    expect(thingsOf(game, 'blur')).toMatchObject([{ isGone: true }])
  })
})

describe.each([TRIO, SCYTHES, BENEATH])('monolith $name', (attack) => {
  it.each([
    ['scorch', 'crypt', 'stone'],
    ['ash', 'swamp', 'soil'],
    ['plank', 'swamp', 'wood'],
  ] as const)('breaks out of a floor of %s what that is of', (floor, setting, ground) => {
    const game = golemAt(12.4, 6.5)
    const { hall, run, boss, play } = game
    hall.floor.fill(floor)
    Object.assign(hall, { setting })
    boss.moves = new Moves({ ...ATTACKS, specials: [] }, run.random)
    const broken = new Map<string, Picture>()
    for (let time = 0; time < LONGEST; time += STEP) {
      if (!boss.actor) begin(game, attack)
      play(STEP)
      for (const { art } of thingsOf(game, ''))
        if (isPicture(art) && /[/-](slab|shard|scratch|cold|bare)-/.test(art.key))
          broken.set(art.key, art)
    }
    expect(broken.size).toBeGreaterThan(1)
    // The slabs of paving are painted from the tile that lay there
    const slabs = [...broken.values()].filter(({ key }) => /slab-\d/.test(key))
    const isGrey = slabs.some((slab) => paint(slab).pixels.includes(colourOf('#3d3639')))
    expect(isGrey).toBe(attack === BENEATH && ground === 'stone')
    for (const { key } of slabs) broken.delete(key)
    for (const key of broken.keys()) expect(key).toContain(`-${ground}`)
    const crumbs = show.burst.mock.calls.flatMap(([kind]) =>
      typeof kind === 'string' || kind.glows ? [] : kind.colours
    )
    expect(new Set(crumbs)).toEqual(new Set(GROUNDS[ground].map(tintOf)))
  })
})

describe.each([
  { attack: TRIO, y: 6.2 },
  { attack: SCYTHES, y: 6.2 },
  // Where only the far end of its scratch would lie on water
  { attack: SCYTHES, y: 4.4 },
  { attack: BENEATH, y: 6.2 },
])('monolith $attack.name $y down the hall', ({ attack, y: down }) => {
  it('breaks no water open, and throws no sparks out of it or out of the dark', () => {
    const game = golemAt(12.4, down)
    const { hall, inSight, run, hero, boss, play } = game
    lay(hall, WATER, ({ y }) => y > 6)
    // On the other side is floor he does not see, as behind a wall
    inSight.fill(0, 0, (Math.floor(down) - 1) * hall.width)
    hero.moveTo({ x: 10.5, y: down })
    // It remembers what it did before: the scythes mow every other time
    boss.moves = new Moves({ ...ATTACKS, specials: [] }, run.random)
    const seen = new Set<string>()
    for (let time = 0; time < LONGEST; time += STEP) {
      if (!boss.actor) begin(game, attack)
      play(STEP)
      const broken = ['pit-', 'crack-', 'scratch-'].flatMap((name) => thingsOf(game, name))
      for (const { art, ...at } of broken) {
        if (!isPicture(art) || seen.has(art.key)) continue
        seen.add(art.key)
        const { width, height } = art
        const middle = pixelAt(at)
        const isWet = (pixel: number, i: number) => {
          const x = middle.x + (i % width) + 0.5 - width / 2
          const y = middle.y + Math.floor(i / width) + 0.5 - height / 2
          return pixel > 0 && !isOnLand(hall, toWorld({ x, y }))
        }
        expect(paint(art).pixels.some(isWet)).toBe(false)
      }
    }
    expect(seen.size).toBeGreaterThan(1)
    expect(strewnOff(game)).toEqual([])
  })
})
