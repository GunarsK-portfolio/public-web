import { Core, Renderer, Scale, WEBGL, type Game } from 'phaser'
import { CALM, Pace, STILL } from './rules/pace'
import { PlayScene } from './scenes/PlayScene'
import { Sfx } from './sfx'
import { PacedGame } from './systems/pacedGame'
import type { GameHandle, GameOptions } from './types'

declare global {
  interface Window {
    // The scene of a test run
    __game?: PlayScene | undefined
  }
}

// About as many game pixels as a desktop window shows
const VIEW = { width: 620, height: 390 }
const MAX_SIZE = 7
// What a browser takes for a press
const PRESSES = ['mousedown', 'touchend', 'keydown']

// The canvas has one pixel for each of the game's, and the browser enlarges it by a whole number of the screen's
function viewOf(parent: HTMLElement) {
  const density = window.devicePixelRatio
  const width = parent.clientWidth * density
  const height = parent.clientHeight * density
  const fit = Math.round(Math.min(width / VIEW.width, height / VIEW.height))
  // A phone's own pixels are tiny, so there each of the game's takes more of them
  const size = Math.min(MAX_SIZE, Math.max(1, fit, Math.round(density * 1.5)))
  return {
    width: Math.max(1, Math.ceil(width / size)),
    height: Math.max(1, Math.ceil(height / size)),
    zoom: size / density,
  }
}

// Phaser's destroy keeps the WebGL context until the browser collects it, and browsers cap live contexts
function releaseContext({ renderer }: Game) {
  if (!('gl' in renderer)) return
  const context = renderer.gl.getExtension('WEBGL_lose_context')
  queueMicrotask(() => context?.loseContext())
}

export function createGame(parent: HTMLElement, options: GameOptions): GameHandle {
  const sfx = new Sfx(options.sound)
  const scene = new PlayScene({ ...options, on: { ...options.on, ready } }, sfx)
  const game = new PacedGame(
    {
      type: WEBGL,
      parent,
      pixelArt: true,
      // Phaser makes a shader for each number of pictures in a batch, 20 ms each time: the first screen needs both of these
      maxTextures: 2,
      // Nothing uses one, and Phaser throws making it while the browser has taken the WebGL context away
      stencil: false,
      // On a laptop with two graphics cards the small one is plenty
      powerPreference: 'low-power',
      banner: false,
      ...viewOf(parent),
      scale: { mode: Scale.NONE },
      // Two fingers: a tap counts while another one rests on the screen
      input: { keyboard: false, activePointers: 2 },
      // The right button acts
      disableContextMenu: true,
      // Real time: Phaser's smoothing slows the game on a slow device after each return to the window
      fps: { smoothStep: false },
      // The CSP blocks the blob: images Phaser loads by default
      loader: { imageLoadType: 'HTMLImageElement' },
      scene,
    },
    new Pace(options.reducedMotion ? STILL : CALM),
    () => scene.isLively
  )
  // Phaser would send each picture to the graphics card a second time, to set a filter the renderer has set by itself
  Object.assign(game.config, { antialias: true })
  // An application, so a screen reader hands it the keys
  game.canvas.role = 'application'
  game.canvas.ariaLabel = 'The dungeon'
  const fit = () => {
    const { width, height, zoom } = viewOf(parent)
    game.scale.resize(width, height)
    // Second: it sets the canvas's CSS size, which resize() skips at a zoom of 1
    game.scale.setZoom(zoom)
    game.redraw()
  }
  const resize = new ResizeObserver(fit)
  resize.observe(parent)
  // A window moved to a screen of another pixel ratio may keep its size; each query knows only its own ratio
  let density: MediaQueryList
  const watchDensity = () => {
    density = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    density.addEventListener('change', onDensity, { once: true })
  }
  const onDensity = () => {
    watchDensity()
    fit()
  }
  watchDensity()
  // The canvas stays in the window while the title card scrolls the page, and Phaser looks only twice a second
  const keepPlace = () => game.scale.updateBounds()
  window.addEventListener('scroll', keepPlace)
  // A finger lifted from an element that is gone by then would stay down for Phaser, which needs only the canvas's
  const keepTouch = (event: TouchEvent) => {
    if (event.target !== game.canvas) event.stopPropagation()
  }
  document.addEventListener('touchstart', keepTouch)
  // Once the scene has drawn its floor again; paused, nothing else would draw the picture
  game.renderer.on(Renderer.Events.RESTORE_WEBGL, () => queueMicrotask(() => game.redraw()))
  // No sound starts before a press on the page, and a boss's fight begins without one
  const unlock = () => sfx.unlock()
  let statsTimer: number | undefined
  if (options.test) window.__game = scene

  function ready() {
    options.on.ready()
    if (!options.test || statsTimer) return
    // Since the visitor opened the page, so the engine's own download counts
    const loadMs = Math.round(performance.now())
    let { drawn } = game
    statsTimer = window.setInterval(() => {
      options.on.stats({ loadMs, fps: game.drawn - drawn })
      drawn = game.drawn
    }, 1000)
  }

  game.events.once(Core.Events.DESTROY, () => releaseContext(game))
  return {
    start: () => {
      // Focusable from here on, so Tab on the title card never lands behind it
      game.canvas.tabIndex = 0
      game.canvas.focus()
      if (navigator.userActivation?.hasBeenActive) unlock()
      PRESSES.forEach((press) => window.addEventListener(press, unlock))
      scene.start()
    },
    setClass: (cls) => scene.setClass(cls),
    setSound: (isOn) => sfx.setOn(isOn),
    use: (id) => scene.heroSystem.act(id),
    pause: () => game.pause(),
    resume: () => {
      game.resume()
      game.canvas.focus()
    },
    rise: () => scene.rise(),
    newRun: (seed, setting) => {
      game.canvas.removeAttribute('tabindex')
      scene.newRun(seed, setting)
    },
    destroy: () => {
      sfx.destroy()
      resize.disconnect()
      density.removeEventListener('change', onDensity)
      window.removeEventListener('scroll', keepPlace)
      document.removeEventListener('touchstart', keepTouch)
      PRESSES.forEach((press) => window.removeEventListener(press, unlock))
      window.clearInterval(statsTimer)
      if (window.__game === scene) window.__game = undefined
      game.destroy(true)
    },
  }
}
