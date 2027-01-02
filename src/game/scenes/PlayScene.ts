import { Loader, Renderer, Scale, Scene, Scenes } from 'phaser'
import { VOID } from '../art/palette'
import { CUBE_INSIDE, HERO_SHEETS, MONSTER_SHEETS, PROPS, TILES } from '../art/sheets'
import { hasAttacks, loadAttacks } from '../attacks'
import { Eye, upFor } from '../rules/eye'
import { Fight, RULE_STEP } from '../rules/fight'
import { Hero, homeOf } from '../rules/hero'
import { createTintFor } from '../rules/light'
import { drawnFor, metWith } from '../rules/monsters'
import { Orders } from '../rules/orders'
import { MAX_STEP } from '../rules/pace'
import { Report } from '../rules/report'
import { nearest, toScreen, type Point } from '../iso'
import { createRun, type Run } from '../run'
import type { Sfx } from '../sfx'
import { Effects } from '../systems/effects'
import { FlamesView } from '../systems/flames'
import { HeroView } from '../systems/hero'
import { Hover } from '../systems/hover'
import { Input } from '../systems/input'
import { LevelView } from '../systems/level'
import { Light } from '../systems/light'
import { LootView } from '../systems/loot'
import { MonstersView } from '../systems/monsters'
import { Particles } from '../systems/particles'
import { ProjectilesView } from '../systems/projectiles'
import { ThingsView } from '../systems/things'
import {
  dropSheet,
  hasPage,
  hasSheet,
  loadPage,
  pagesOf,
  paintEffects,
  type Page,
} from '../systems/textures'
import type { GameOptions, HeroClass } from '../types'
import { generate } from '../world/generate'
import { canStand, walkOn } from '../world/grid'
import { BOSS_KINDS } from '../world/bosses'
import type { Level, LevelObject, MonsterKind } from '../world/level'
import { SETTINGS, type SettingId } from '../world/settings'

// Pixels from the hero's feet up to where the camera looks
const EYE_HEIGHT = 18
const sheetsOf = (kinds: readonly MonsterKind[]) =>
  drawnFor(kinds).map((kind) => MONSTER_SHEETS[kind])
// These come once he has started, a page at a time
const BOSS_SHEETS = sheetsOf(BOSS_KINDS)
// Seconds until a page that failed is asked for again
const RETRY = 5
// The share of its speed the game goes on at while it stands still, and the longest it does
const FROZEN = 0.0001
const LONGEST_FREEZE = 0.2

// Wires the systems together; the rules are theirs
export class PlayScene extends Scene {
  run: Run
  level!: Level
  // The E2E tests know it by this name
  heroSystem!: Orders
  private effects!: Effects
  private view!: LevelView
  private light!: Light
  private controls!: Input
  private eye!: Eye
  private report!: Report
  private fight!: Fight
  private particles!: Particles
  private heroView!: HeroView
  private monstersView!: MonstersView
  private lootView!: LootView
  private projectilesView!: ProjectilesView
  private flamesView!: FlamesView
  private thingsView!: ThingsView
  // Seconds it still stands still
  private frozen = 0
  // The bosses' of this level, the final one's last, and when each that was asked for may be again
  private latePages: Page[] = []
  private readonly dueAt = new Map<string, number>()
  // Another level is asked for and not there yet
  private isStale = false

  constructor(
    private readonly options: GameOptions,
    private readonly sfx: Sfx
  ) {
    super('play')
    this.run = createRun(options)
  }

  preload() {
    const { on } = this.options
    this.load.on(Loader.Events.PROGRESS, on.progress)
    this.load.once(Loader.Events.FILE_LOAD_ERROR, ({ key }: Loader.File) =>
      on.error(new Error(`The art did not load: ${key}`))
    )
    const common = Object.values(MONSTER_SHEETS).filter((sheet) => !BOSS_SHEETS.includes(sheet))
    const met = sheetsOf(this.met)
    const sheets = [...Object.values(HERO_SHEETS), ...common, ...met, CUBE_INSIDE, PROPS, TILES]
    for (const page of sheets.flatMap(pagesOf)) loadPage(this, page)
  }

  create() {
    const { projects, reducedMotion, on } = this.options
    const { seed, setting, boss, level: startLevel } = this.run
    this.isStale = false
    // What fails from here on ends no game
    this.load.removeAllListeners()
    paintEffects(this)
    this.level = generate(seed, setting, { projects, boss })
    const needed = sheetsOf(this.level.monsters.map(({ kind }) => kind))
    // Nothing shows the last level's any more
    for (const sheet of BOSS_SHEETS) if (!needed.includes(sheet)) dropSheet(this, sheet)
    this.latePages = needed.filter((sheet) => BOSS_SHEETS.includes(sheet)).flatMap(pagesOf)
    this.dueAt.clear()
    this.effects = new Effects(this, reducedMotion)
    this.view = new LevelView(this, this.level, this.effects)
    const tintFor = createTintFor(SETTINGS[setting].tint)
    this.light = new Light(this, this.level, this.view, tintFor)
    this.particles = new Particles(this)
    this.monstersView = new MonstersView(this, tintFor, reducedMotion, this.level)
    this.lootView = new LootView(this, tintFor)
    this.projectilesView = new ProjectilesView(this, this.particles)
    this.thingsView = new ThingsView(this, tintFor)
    const { explored, inSight } = this.light
    this.fight = this.buildFight()
    const { walk, overhead } = this.fight
    const isOpen = (at: Point) => canStand(walk, at, 0)
    const isFree = (at: Point) => canStand(overhead, at, 0)
    this.flamesView = new FlamesView(this, isOpen, isFree, reducedMotion)
    this.heroView = new HeroView(this, this.fight.hero, this.runOf, tintFor, reducedMotion)
    this.heroSystem = new Orders(this.fight, (object) => this.use(object))
    const hover = new Hover(this.view, explored, this.fight)
    this.controls = new Input(this, this.heroSystem, hover)
    this.eye = new Eye()
    const sight = { explored, inSight, walls: this.view.walls }
    this.report = new Report(on, this.level, sight, () => this.fight.seen, startLevel)

    this.cameras.main.setBackgroundColor(VOID)
    this.scale.on(Scale.Events.RESIZE, this.light.lookAgain)
    this.renderer.on(Renderer.Events.RESTORE_WEBGL, this.view.drawFloor)
    this.events.once(Scenes.Events.SHUTDOWN, this.tidy)
    this.events.once(Scenes.Events.DESTROY, this.tidy)
    this.events.once(Scenes.Events.POST_UPDATE, () => {
      const { level } = this
      // Nothing to the page once he has left it or picked another
      const tell = (done: () => void) => {
        if (this.level === level && !this.isStale) done()
      }
      // One that stays away would leave its boss out and the seal shut, so he does not begin without them
      const kinds = new Set(level.monsters.map(({ kind }) => kind))
      Promise.all([...kinds].map(loadAttacks)).then(
        () => tell(on.ready),
        (error: Error) => tell(() => on.error(error))
      )
    })
  }

  // The one he starts in front of and all that stand with it, there from the start
  private get met() {
    const { boss } = this.run
    return boss ? metWith(boss) : []
  }

  // Whether something moves, or loads; the torches alone need few pictures
  get isLively() {
    if (!this.eye || this.isStale) return true
    return (
      this.controls.isLively ||
      this.fight.hero.isOnTheMove ||
      !this.eye.isSettled ||
      this.fight.isLively ||
      this.particles.isLively ||
      this.flamesView.isLively ||
      this.effects.isLively
    )
  }

  override update(time: number, delta: number) {
    // The old level would play on in the new run
    if (this.isStale) {
      // Cut off in the middle, the loader would ask for its files twice
      if (!this.load.isLoading()) this.scene.restart()
      return
    }
    const real = Math.min(MAX_STEP, delta / 1000)
    const dt = this.frozen > 0 ? real * FROZEN : real
    this.frozen -= real
    const seconds = time / 1000
    const { effects, fight, heroSystem, light, particles, projectilesView } = this
    const { hero } = heroSystem
    if (this.controls.isOn) this.loadLate(seconds)
    const steer = this.controls.update(dt)
    const steps = Math.ceil(dt / RULE_STEP)
    for (let step = 0; step < steps; step++) this.goOn(dt / steps, steer)

    effects.update(seconds, dt)
    projectilesView.update(dt, fight.projectiles, fight.isSeen)
    particles.update(dt)
    const { stage } = fight
    this.flamesView.update(dt, fight.fires, stage.jets, fight.isSeen)
    const flying = projectilesView.lampsOf(fight.projectiles)
    const lamps = [...effects.lamps, ...flying, ...stage.lamps]
    light.update(hero, effects.flickerAt(seconds), lamps, stage.darkness)
    const pointedAt = this.controls.hovered
    this.thingsView.update(stage, light.brightnessAt, pointedAt)
    this.view.update(hero)
    this.view.blow(stage.gusts)
    this.monstersView.update(seconds, fight.monsters, light.brightnessAt, pointedAt)
    this.lootView.update(fight.loot.drops, light.brightnessAt, pointedAt)
    this.view.pointAt(pointedAt)
    const bosses = [...this.monstersView.bosses, ...this.thingsView.bodies]
    this.heroView.update(seconds, dt, light.brightnessAt(hero), bosses)
    this.look(dt)
    this.report.update(dt, this.run, hero, pointedAt ?? heroSystem.target)
  }

  start() {
    this.controls.isOn = true
  }

  rise() {
    this.fight.revive()
    // There at once, not across the whole level
    this.eye = new Eye()
  }

  newRun(seed: number, setting: SettingId) {
    this.run = createRun({ cls: this.run.cls, seed, setting })
    // create() builds from the newest run, however many were asked for until then
    if (!this.level) return
    this.isStale = true
    this.controls.isOn = false
  }

  setClass(cls: HeroClass) {
    this.run = createRun({ ...this.run, cls })
  }

  private readonly runOf = () => this.run

  private buildFight() {
    const walk = walkOn(this.level, () => this.run.isSealOpen)
    const hero = new Hero(homeOf(this.level, this.run.boss), walk)
    const { number, flare, shake, kick } = this.effects
    const show = {
      isStill: this.options.reducedMotion,
      number,
      flare,
      shake,
      kick,
      freeze: (seconds: number) => {
        this.frozen = Math.min(LONGEST_FREEZE, seconds)
      },
      burst: this.particles.burst,
      scorch: this.view.scorch,
      play: this.sfx.play,
      change: this.light.lookAgain,
      refuse: this.options.on.refused,
    }
    const hasArt = (kind: MonsterKind) => hasSheet(this, MONSTER_SHEETS[kind]) && hasAttacks(kind)
    return new Fight(this.level, hero, walk, this.light.inSight, show, this.runOf, hasArt)
  }

  private goOn(dt: number, steer: Point | null) {
    this.run.time += dt
    this.heroSystem.update(dt, steer)
    // Until he starts, the level is a backdrop
    if (this.controls.isOn) this.fight.update(dt)
  }

  // The next page, the longest due first, so one that fails holds up no other
  private loadLate(now: number) {
    if (this.load.isLoading()) return
    const dueAt = ({ key }: Page) => this.dueAt.get(key) ?? 0
    const due = this.latePages.filter((page) => !hasPage(this, page) && now >= dueAt(page))
    const page = nearest(due, dueAt)
    if (!page) return
    this.dueAt.set(page.key, now + RETRY)
    loadPage(this, page)
    this.load.start()
  }

  private use(object: LevelObject) {
    const { kind, content, project } = object
    if (!content) return
    if (content === 'shrine') {
      this.report.tellShrine(this.run, this.fight.drinkAt(object))
      return
    }
    if (this.fight.read(object) && kind === 'chest') {
      this.view.openChest(object)
      this.sfx.play('open')
    }
    if (content !== 'loot') this.options.on.panel(content, project)
  }

  private look(dt: number) {
    const { hero, stage } = this.fight
    this.eye.follow(toScreen(hero), dt, upFor(this.scale.height, hero, stage.bosses))
    const { x, y } = this.effects.tremble
    this.cameras.main.setScroll(
      this.eye.x + x - Math.floor(this.scale.width / 2),
      this.eye.y + y - EYE_HEIGHT - Math.floor(this.scale.height / 2)
    )
  }

  // A new run shuts the scene down, leaving the page destroys it; either way once
  private readonly tidy = () => {
    this.events.off(Scenes.Events.SHUTDOWN, this.tidy)
    this.events.off(Scenes.Events.DESTROY, this.tidy)
    this.scale.off(Scale.Events.RESIZE, this.light.lookAgain)
    this.renderer.off(Renderer.Events.RESTORE_WEBGL, this.view.drawFloor)
    this.controls.destroy()
    this.light.destroy()
    this.thingsView.destroy()
    // What it still waits for must not start the page's clock for a game that is gone
    this.isStale = true
  }
}
