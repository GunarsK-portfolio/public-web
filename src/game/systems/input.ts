import { Input as PhaserInput, type Scene } from 'phaser'
import { ABILITY_KEYS, DRINK, STEER, USE } from '../controls'
import { centreOf, toWorld, type Point } from '../iso'
import type { Aim } from '../rules/fight'
import { Drop } from '../rules/loot'
import { Monster } from '../rules/monster'
import type { Orders } from '../rules/orders'
import type { Pointable } from '../rules/report'
import type { Hover } from './hover'

const GAME_KEYS = new Set([
  ...Object.keys(STEER),
  ...[USE, DRINK, ...ABILITY_KEYS].flatMap(({ codes }) => codes),
])
const RIGHT_BUTTON = 2
// Seconds a press lasts before the hero follows the pointer, and between two looks at it
const HOLD_AFTER = 0.25
const HOLD_EVERY = 0.18

// Mouse, touch and keys. Presses come from the DOM and wait for the next update, so a short tap is never lost
export class Input {
  isOn = false
  // What is under the mouse
  hovered: Pointable | undefined
  private readonly held = new Set<string>()
  private readonly pressed = new Set<string>()
  private pointer: PhaserInput.Pointer | undefined
  // The monster a press began on
  private foe: Monster | undefined
  private holdFor = 0

  constructor(
    private readonly scene: Scene,
    private readonly orders: Orders,
    private readonly hover: Hover
  ) {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.letGo)
    scene.input.on(PhaserInput.Events.POINTER_DOWN, this.onPointerDown)
    scene.input.on(PhaserInput.Events.POINTER_UP, this.onPointerUp)
    scene.input.on(PhaserInput.Events.POINTER_UP_OUTSIDE, this.onPointerUp)
    scene.input.on(PhaserInput.Events.POINTER_MOVE, this.lookUnderMouse)
  }

  // Whether a key or a press asks for something
  get isLively() {
    return this.held.size > 0 || this.pressed.size > 0 || !!this.pointer
  }

  update(dt: number) {
    this.act()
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

  private act() {
    const isPressed = ({ codes }: typeof USE) => codes.some((code) => this.pressed.has(code))
    if (isPressed(USE)) this.orders.useNearest()
    if (isPressed(DRINK)) this.orders.act('potion')
    ABILITY_KEYS.forEach((abilityKey, key) => {
      if (isPressed(abilityKey)) this.orders.actWith(key, this.aimUnderMouse())
      // The first one goes on while its key is held
      else if (key === 0 && abilityKey.codes.some((code) => this.held.has(code)))
        this.orders.hold(this.aimUnderMouse())
    })
  }

  // Nothing without a mouse on the level: an ability finds its own monster then
  private aimUnderMouse(): Aim | undefined {
    if (!this.isMouseThere) return undefined
    return this.aimAt(this.hovered, this.scene.input.activePointer)
  }

  // What stands under the pointer is aimed at where it stands, not at the floor its picture hides
  private aimAt(target: Pointable | undefined, pointer: PhaserInput.Pointer): Aim {
    if (!target) return this.floorAt(pointer)
    return target instanceof Monster || target instanceof Drop ? target : centreOf(target)
  }

  // A lifted finger, or a mouse on the page's own controls or never seen on the level, points at nothing
  private get isMouseThere() {
    const { activePointer, isOver } = this.scene.input
    return isOver && activePointer.moveTime > 0 && !activePointer.wasTouch
  }

  private steer(): Point | null {
    const way = { x: 0, y: 0 }
    for (const code of new Set([...this.held, ...this.pressed])) {
      way.x += STEER[code]?.x ?? 0
      way.y += STEER[code]?.y ?? 0
    }
    return way.x || way.y ? way : null
  }

  // Holding the button keeps the hero at the monster, or walking to the pointer
  private follow(dt: number) {
    // isDown would count the other buttons too
    if (!this.pointer?.primaryDown) return this.letGoOfPointer()
    // First what waits, and the monster he is on his way to: another finger or a key may have asked for it
    if (this.orders.next || this.orders.foe) return
    if (this.foe) {
      if (this.foe.isAlive) this.orders.hold(this.foe)
      return
    }
    this.holdFor -= dt
    if (this.holdFor > 0) return
    this.holdFor = HOLD_EVERY
    this.orders.goTo(this.floorAt(this.pointer))
  }

  private pointOf({ x, y }: PhaserInput.Pointer): Point {
    return this.scene.cameras.main.getWorldPoint(x, y)
  }

  private floorAt(pointer: PhaserInput.Pointer): Point {
    return toWorld(this.pointOf(pointer))
  }

  private underPointer(pointer: PhaserInput.Pointer): Pointable | undefined {
    return this.isOn ? this.hover.at(this.pointOf(pointer)) : undefined
  }

  private readonly onPointerDown = (pointer: PhaserInput.Pointer) => {
    // On a Mac, Ctrl and a click are the right button: Phaser takes the left one back then
    const isRight = pointer.button === RIGHT_BUTTON || (!pointer.button && !pointer.primaryDown)
    if (!this.isOn || (pointer.button > 0 && !isRight)) return
    // Phaser keeps the browser from moving the focus here, and the keys are for what has it
    this.scene.game.canvas.focus()
    const target = this.underPointer(pointer)
    const aim = this.aimAt(target, pointer)
    // The left button may stay down meanwhile
    if (isRight) return this.orders.repeat(aim)
    this.letGoOfPointer()
    if (pointer.event.shiftKey) return this.orders.actWith(0, aim, true)
    if (target instanceof Drop) return this.orders.goPick(target)
    if (target && !(target instanceof Monster)) return this.orders.goUse(target)
    this.pointer = pointer
    if (target) {
      this.foe = target
      this.orders.actWith(0, target)
      return
    }
    this.orders.goTo(aim)
    this.holdFor = HOLD_AFTER
  }

  // At once: by the next picture the same pointer may be another finger's
  private readonly onPointerUp = (pointer: PhaserInput.Pointer) => {
    if (pointer === this.pointer && !pointer.primaryDown) this.letGoOfPointer()
  }

  private readonly lookUnderMouse = () => {
    this.hovered = this.isMouseThere ? this.underPointer(this.scene.input.activePointer) : undefined
    const cursor = this.hovered instanceof Monster ? 'crosshair' : 'pointer'
    this.scene.input.setDefaultCursor(this.hovered ? cursor : 'default')
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    // A key still held from the level must not press or scroll the panel it opened
    if (event.repeat && this.held.has(event.code)) return event.preventDefault()
    if (!GAME_KEYS.has(event.code) || event.ctrlKey || event.metaKey || event.altKey) return
    // A button and a link need only Space for themselves, a field and a dialog every key
    const needy = event.code === 'Space' ? 'a, button, input, dialog' : 'input, dialog'
    if (event.target instanceof Element && event.target.closest(needy)) return
    if (!this.isOn || this.scene.game.isPaused) return
    event.preventDefault()
    this.held.add(event.code)
    if (!event.repeat) this.pressed.add(event.code)
  }

  private readonly onKeyUp = (event: KeyboardEvent) => {
    this.held.delete(event.code)
    // A Mac never tells of a key let go while Cmd is down; one still held comes back as it repeats
    if (event.key === 'Meta') this.held.clear()
  }

  private readonly letGo = () => {
    this.held.clear()
    this.letGoOfPointer()
  }

  private letGoOfPointer() {
    this.pointer = undefined
    this.foe = undefined
  }
}
