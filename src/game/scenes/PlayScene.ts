import { Loader, Renderer, Scale, Scene, Scenes } from 'phaser'
import { HEROES, PROPS, TILES } from '../art/sheets'
import { Eye } from '../rules/eye'
import { Report } from '../rules/report'
import { createRun, drink, type Run } from '../run'
import type { Sfx } from '../sfx'
import { Effects } from '../systems/effects'
import { HeroSystem } from '../systems/hero'
import { Hover } from '../systems/hover'
import { Input } from '../systems/input'
import { LevelView } from '../systems/level'
import { Light } from '../systems/light'
import { loadSheet, paintEffects } from '../systems/textures'
import type { GameOptions, HeroClass } from '../types'
import { generate } from '../world/generate'
import { walkOn } from '../world/grid'
import { indexAt, type Level, type LevelObject } from '../world/level'

// Pixels from the hero's feet up to where the camera looks
const EYE_HEIGHT = 18
// A picture after a hitch covers no more than this many seconds; six pictures a second still cover their whole time
const MAX_STEP = 0.2

// Wires the systems together; the rules are theirs
export class PlayScene extends Scene {
  run: Run
  level!: Level
  heroSystem!: HeroSystem
  private effects!: Effects
  private view!: LevelView
  private light!: Light
  private controls!: Input
  private eye!: Eye
  private report!: Report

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
    for (const sheet of [...Object.values(HEROES), PROPS, TILES]) loadSheet(this, sheet)
  }

  create() {
    const { projects, reducedMotion, on } = this.options
    const { seed, setting, cls } = this.run
    paintEffects(this)
    this.level = generate(seed, setting, { projects })
    this.effects = new Effects(this, reducedMotion)
    this.view = new LevelView(this, this.level, this.effects)
    this.light = new Light(this, this.level, this.view)
    const walk = walkOn(this.level, () => this.run.isSealOpen)
    this.heroSystem = new HeroSystem(this, this.level, walk, cls, (object) => this.use(object))
    const hover = new Hover(this.view, this.light.explored)
    this.controls = new Input(this, this.heroSystem, hover)
    this.eye = new Eye()
    const { explored, inSight } = this.light
    this.report = new Report(on, this.level, { explored, inSight, walls: this.view.walls })

    this.cameras.main.setBackgroundColor('#050408')
    this.scale.on(Scale.Events.RESIZE, this.light.lookAgain)
    this.renderer.on(Renderer.Events.RESTORE_WEBGL, this.view.drawFloor)
    this.events.once(Scenes.Events.SHUTDOWN, this.tidy)
    this.events.once(Scenes.Events.DESTROY, this.tidy)
    this.events.once(Scenes.Events.POST_UPDATE, on.ready)
  }

  // Whether something moves, or loads; the torches alone need few pictures
  get isLively() {
    if (!this.eye) return true
    return this.controls.isBusy || this.heroSystem.hero.isOnTheMove || !this.eye.isSettled
  }

  override update(time: number, delta: number) {
    const dt = Math.min(MAX_STEP, delta / 1000)
    const seconds = time / 1000
    const { hero } = this.heroSystem
    this.run.time += dt
    this.heroSystem.update(dt, this.controls.update(dt))
    this.effects.update(seconds)
    this.light.update(hero, this.effects.flickerAt(seconds))
    this.view.update(hero)
    const { x, y } = hero.cell
    this.heroSystem.draw(this.light.brightness[indexAt(this.level, x, y)] ?? 1)
    this.look(dt)
    this.report.update(dt, this.run, hero, this.controls.hovered ?? this.heroSystem.target)
  }

  start() {
    this.controls.isOn = true
  }

  newRun(seed: number) {
    this.run = createRun({ ...this.run, seed })
    this.scene.restart()
  }

  setClass(cls: HeroClass) {
    this.run = createRun({ ...this.run, cls })
    this.heroSystem?.setClass(cls)
  }

  private use(object: LevelObject) {
    const { kind, content, project } = object
    if (!content) return
    if (content === 'shrine') {
      const isFilled = drink(this.run, object)
      if (isFilled) this.sfx.heal()
      this.report.tellShrine(this.run, isFilled)
      return
    }
    if (kind === 'chest' && !this.run.objectsRead.has(object)) {
      this.view.openChest(object)
      this.sfx.open()
    }
    this.run.objectsRead.add(object)
    this.options.on.panel(content, project)
  }

  private look(dt: number) {
    this.eye.follow(this.heroSystem.at, dt)
    this.cameras.main.setScroll(
      this.eye.x - Math.floor(this.scale.width / 2),
      this.eye.y - EYE_HEIGHT - Math.floor(this.scale.height / 2)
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
