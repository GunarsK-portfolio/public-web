import { Loader, Renderer, Scale, Scene, Scenes } from 'phaser'
import { VOID } from '../art/palette'
import { CUBE_INSIDE, HERO_SHEETS, MONSTER_SHEETS, PROPS, TILES } from '../art/sheets'
import { Eye } from '../rules/eye'
import { Fight, RULE_STEP } from '../rules/fight'
import { Hero } from '../rules/hero'
import { createTintFor } from '../rules/light'
import { Orders } from '../rules/orders'
import { MAX_STEP } from '../rules/pace'
import { Report } from '../rules/report'
import { centreOf, toScreen, type Point } from '../iso'
import { createRun, type Run } from '../run'
import type { Sfx } from '../sfx'
import { Effects } from '../systems/effects'
import { HeroView } from '../systems/hero'
import { Hover } from '../systems/hover'
import { Input } from '../systems/input'
import { LevelView } from '../systems/level'
import { Light } from '../systems/light'
import { LootView } from '../systems/loot'
import { MonstersView } from '../systems/monsters'
import { Particles } from '../systems/particles'
import { ProjectilesView } from '../systems/projectiles'
import { hasSheet, loadSheet, paintEffects } from '../systems/textures'
import type { ActionId, GameOptions, HeroClass } from '../types'
import { generate } from '../world/generate'
import { walkOn } from '../world/grid'
import type { Level, LevelObject } from '../world/level'
import { SETTINGS, type SettingId } from '../world/settings'

// Pixels from the hero's feet up to where the camera looks
const EYE_HEIGHT = 18
// These sheets come once he has started, and the seconds until one that failed is asked for again
const LATE = [MONSTER_SHEETS.monolith, MONSTER_SHEETS.micro]
const LATE_EVERY = 5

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
  private lateIn = 0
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
    const monsters = Object.values(MONSTER_SHEETS).filter((sheet) => !LATE.includes(sheet))
    for (const sheet of [...Object.values(HERO_SHEETS), ...monsters, CUBE_INSIDE, PROPS, TILES])
      loadSheet(this, sheet)
  }

  create() {
    const { projects, reducedMotion, on } = this.options
    const { seed, setting, cls } = this.run
    this.isStale = false
    // What fails from here on ends no game
    this.load.removeAllListeners()
    paintEffects(this)
    this.level = generate(seed, setting, { projects })
    this.effects = new Effects(this, reducedMotion)
    this.view = new LevelView(this, this.level, this.effects)
    const tintFor = createTintFor(SETTINGS[setting].tint)
    this.light = new Light(this, this.level, this.view, tintFor)
    this.particles = new Particles(this)
    this.monstersView = new MonstersView(this, tintFor, reducedMotion)
    this.lootView = new LootView(this, tintFor)
    this.projectilesView = new ProjectilesView(this, this.particles)
    const { explored, inSight } = this.light
    this.fight = this.buildFight(cls)
    this.heroView = new HeroView(this, this.fight.hero, this.runOf, tintFor, reducedMotion)
    this.heroSystem = new Orders(this.level, this.fight, this.runOf, (object) => this.use(object))
    const hover = new Hover(this.view, explored, this.fight)
    this.controls = new Input(this, this.heroSystem, hover)
    this.eye = new Eye()
    const sight = { explored, inSight, walls: this.view.walls }
    this.report = new Report(on, this.level, sight, () => this.fight.seen)

    this.cameras.main.setBackgroundColor(VOID)
    this.scale.on(Scale.Events.RESIZE, this.light.lookAgain)
    this.renderer.on(Renderer.Events.RESTORE_WEBGL, this.view.drawFloor)
    this.events.once(Scenes.Events.SHUTDOWN, this.tidy)
    this.events.once(Scenes.Events.DESTROY, this.tidy)
    this.events.once(Scenes.Events.POST_UPDATE, () => {
      if (!this.isStale) on.ready()
    })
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
      this.effects.isLively
    )
  }

  override update(time: number, delta: number) {
    // The old level would play on in the new run
    if (this.isStale) {
      if (this.canRestart) this.scene.restart()
      return
    }
    const dt = Math.min(MAX_STEP, delta / 1000)
    const seconds = time / 1000
    const { effects, fight, heroSystem, light, particles, projectilesView } = this
    const { hero } = heroSystem
    if (this.controls.isOn) this.loadLate(dt)
    const steer = this.controls.update(dt)
    const steps = Math.ceil(dt / RULE_STEP)
    for (let step = 0; step < steps; step++) this.goOn(dt / steps, steer)

    effects.update(seconds, dt)
    projectilesView.update(dt, fight.projectiles, fight.isSeen)
    particles.update(dt)
    const lamps = [...effects.lamps, ...projectilesView.lampsOf(fight.projectiles)]
    light.update(hero, effects.flickerAt(seconds), lamps)
    this.view.update(hero)
    const pointedAt = this.controls.hovered
    this.monstersView.update(seconds, fight.monsters, light.brightnessAt, pointedAt)
    this.lootView.update(fight.loot.drops, light.brightnessAt, pointedAt)
    this.view.pointAt(pointedAt)
    this.heroView.update(seconds, dt, light.brightnessAt(hero))
    this.look(dt)
    this.report.update(dt, this.run, hero, pointedAt ?? heroSystem.target)
  }

  start() {
    this.controls.isOn = true
  }

  act(id: ActionId) {
    this.heroSystem.act(id)
  }

  rise() {
    this.fight.revive()
    // There at once, not across the whole level
    this.eye = new Eye()
  }

  newRun(seed: number, setting: SettingId) {
    this.run = createRun({ ...this.run, seed, setting })
    // create() builds from the newest run, however many were asked for until then
    if (!this.level) return
    this.isStale = true
    this.controls.isOn = false
  }

  setClass(cls: HeroClass) {
    this.run = createRun({ ...this.run, cls })
    // The old level's picture stands still, and create() dresses the new hero
    if (!this.isStale) this.heroView?.changeClass()
  }

  // Cut off in the middle, the loader would ask for its files twice; without a WebGL context Phaser builds no level
  private get canRestart() {
    const { contextLost } = this.renderer as Renderer.WebGL.WebGLRenderer
    return !contextLost && !this.load.isLoading()
  }

  private readonly runOf = () => this.run

  private buildFight(cls: HeroClass) {
    const { entrance } = this.level
    const walk = walkOn(this.level, () => this.run.isSealOpen)
    const home = centreOf({ x: entrance.cx, y: entrance.cy + 1 })
    const hero = new Hero(home, walk, HERO_SHEETS[cls].meta.stride)
    const { number, flare, shake } = this.effects
    const show = {
      number,
      flare,
      shake,
      burst: this.particles.burst,
      scorch: this.view.scorch,
      play: this.sfx.play,
      change: this.light.lookAgain,
      refuse: this.options.on.refused,
    }
    return new Fight(this.level, hero, walk, this.light.inSight, show, this.runOf)
  }

  private goOn(dt: number, steer: Point | null) {
    this.run.time += dt
    this.heroSystem.update(dt, steer)
    // Until he starts, the level is a backdrop
    if (this.controls.isOn) this.fight.update(dt)
  }

  // The seal waits for them
  private loadLate(dt: number) {
    const missing = LATE.filter((sheet) => !hasSheet(this, sheet))
    this.fight.lair.isReady = !missing.length
    this.lateIn -= dt
    if (!missing.length || this.lateIn > 0 || this.load.isLoading()) return
    this.lateIn = LATE_EVERY
    for (const sheet of missing) loadSheet(this, sheet)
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
    const { hero } = this.fight
    this.eye.follow(toScreen(hero), dt)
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
  }
}
