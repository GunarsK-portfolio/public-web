import { Core, Scale, WEBGL, type Game } from 'phaser'
import { Pace } from './rules/pace'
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
// Pictures a second while only the torches flicker, and with reduced motion, when only the hero breathes
const CALM = 12
const STILL = 6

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
      // On a laptop with two graphics cards the small one is plenty
      powerPreference: 'low-power',
      banner: false,
      ...viewOf(parent),
      scale: { mode: Scale.NONE },
      // Two fingers: a tap counts while another one rests on the screen
      input: { keyboard: false, activePointers: 2 },
      // Real time: Phaser's smoothing slows the game on a slow device after each return to the window
      fps: { smoothStep: false },
      // The CSP blocks the blob: images Phaser loads by default
      loader: { imageLoadType: 'HTMLImageElement' },
      scene,
    },
    new Pace(options.reducedMotion ? STILL : CALM),
    () => scene.isLively
  )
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
  // A window moved to a screen of another pixel ratio may keep its size
  const density = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
  density.addEventListener('change', fit)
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
      sfx.unlock()
      scene.start()
    },
    setClass: (cls) => scene.setClass(cls),
    setSound: (isOn) => sfx.setOn(isOn),
    pause: () => game.pause(),
    resume: () => {
      game.resume()
      game.canvas.focus()
    },
    newRun: (seed) => {
      game.canvas.removeAttribute('tabindex')
      scene.newRun(seed)
    },
    destroy: () => {
      sfx.destroy()
      resize.disconnect()
      density.removeEventListener('change', fit)
      window.clearInterval(statsTimer)
      if (window.__game === scene) window.__game = undefined
      game.destroy(true)
    },
  }
}
