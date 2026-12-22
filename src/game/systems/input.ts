import { Input as PhaserInput, type Scene } from 'phaser'
import { toWorld, type Point } from '../iso'
import type { LevelObject } from '../world/level'
import type { HeroSystem } from './hero'
import type { Hover } from './hover'

// The way each key points, in cells: up the screen is towards -x and -y
const STEER: Record<string, Point> = {
  KeyW: { x: -1, y: -1 },
  ArrowUp: { x: -1, y: -1 },
  KeyS: { x: 1, y: 1 },
  ArrowDown: { x: 1, y: 1 },
  KeyA: { x: -1, y: 1 },
  ArrowLeft: { x: -1, y: 1 },
  KeyD: { x: 1, y: -1 },
  ArrowRight: { x: 1, y: -1 },
}
const USE = ['KeyE', 'Space']
// Seconds a press lasts before the hero follows the pointer, and between two looks at it
const HOLD_AFTER = 0.25
const HOLD_EVERY = 0.18

// Mouse, touch and keys. Presses come from the DOM and wait for the next update, so a short tap is never lost
export class Input {
  isOn = false
  // The object under the mouse
  hovered: LevelObject | undefined
  private readonly held = new Set<string>()
  private readonly pressed = new Set<string>()
  private pointer: PhaserInput.Pointer | undefined
  private holdFor = 0

  constructor(
    private readonly scene: Scene,
    private readonly hero: HeroSystem,
    private readonly hover: Hover
  ) {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.letGo)
    scene.input.on(PhaserInput.Events.POINTER_DOWN, this.onPointerDown)
    scene.input.on(PhaserInput.Events.POINTER_MOVE, this.lookUnderMouse)
  }

  // Whether a key or a press asks for something
  get isBusy() {
    return this.isOn && (this.held.size > 0 || this.pressed.size > 0 || !!this.pointer)
  }

  update(dt: number) {
    if (this.isOn && USE.some((code) => this.pressed.has(code))) this.hero.useNearest()
    const steer = this.steer()
    this.pressed.clear()
    if (steer) this.letGoOfPointer()
    this.follow(dt)
    // The picture may have moved under a still mouse
    this.lookUnderMouse()
    return steer
  }

  destroy() {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.letGo)
  }

  private steer(): Point | null {
    const way = { x: 0, y: 0 }
    for (const code of new Set([...this.held, ...this.pressed])) {
      way.x += STEER[code]?.x ?? 0
      way.y += STEER[code]?.y ?? 0
    }
    return this.isOn && (way.x || way.y) ? way : null
  }

  // Holding the button keeps the hero walking to the pointer
  private follow(dt: number) {
    // isDown would count the other buttons too
    if (!this.pointer?.primaryDown) return this.letGoOfPointer()
    this.holdFor -= dt
    if (this.holdFor > 0) return
    this.holdFor = HOLD_EVERY
    const { x, y } = this.pointOf(this.pointer)
    this.hero.goTo(toWorld(x, y))
  }

  private pointOf({ x, y }: PhaserInput.Pointer): Point {
    return this.scene.cameras.main.getWorldPoint(x, y)
  }

  private objectAt(pointer: PhaserInput.Pointer): LevelObject | undefined {
    return this.isOn ? this.hover.at(this.pointOf(pointer)) : undefined
  }

  private readonly onPointerDown = (pointer: PhaserInput.Pointer) => {
    if (!this.isOn || pointer.button > 0) return
    // Phaser keeps the browser from moving the focus here, and the keys are for what has it
    this.scene.game.canvas.focus()
    this.letGoOfPointer()
    const object = this.objectAt(pointer)
    if (object) {
      this.hero.goUse(object)
      return
    }
    const { x, y } = this.pointOf(pointer)
    this.hero.goTo(toWorld(x, y))
    this.pointer = pointer
    this.holdFor = HOLD_AFTER
  }

  private readonly lookUnderMouse = () => {
    const { activePointer, isOver } = this.scene.input
    // A lifted finger, or a mouse on the page's own controls or never seen on the crypt, points at nothing
    const isThere = isOver && activePointer.moveTime > 0 && !activePointer.wasTouch
    this.hovered = isThere ? this.objectAt(activePointer) : undefined
    this.scene.input.setDefaultCursor(this.hovered ? 'pointer' : 'default')
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    // A key still held from the crypt must not press or scroll the panel it opened
    if (event.repeat && this.held.has(event.code)) return event.preventDefault()
    const isGameKey = event.code in STEER || USE.includes(event.code)
    const onControl =
      event.target instanceof Element && event.target.closest('a, button, input, dialog')
    if (!isGameKey || onControl || event.ctrlKey || event.metaKey || event.altKey) return
    if (!this.isOn || this.scene.game.isPaused) return
    event.preventDefault()
    this.held.add(event.code)
    if (!event.repeat) this.pressed.add(event.code)
  }

  private readonly onKeyUp = (event: KeyboardEvent) => {
    this.held.delete(event.code)
  }

  private readonly letGo = () => {
    this.held.clear()
    this.letGoOfPointer()
  }

  private letGoOfPointer() {
    this.pointer = undefined
  }
}
