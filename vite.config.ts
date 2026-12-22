import { defineConfig, loadEnv, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import fs from 'fs'
import path from 'path'
import { SITE } from './src/site.ts'

// Fills index.html's %site.<field>% placeholders
const siteHtml: Plugin = {
  name: 'site-html',
  transformIndexHtml: (html) =>
    html.replace(/%site\.(\w+)%/g, (_, field: string) => {
      if (!(field in SITE)) throw new Error(`index.html names an unknown site field: ${field}`)
      return SITE[field as keyof typeof SITE]
    }),
}

// The dev server's certificate settings, from the shell or the .env files of its mode
const env = loadEnv('development', process.cwd())
const certDir =
  env.VITE_CERT_DIR || path.resolve(import.meta.dirname, '../infrastructure/docker/traefik/certs')
const certFile = env.VITE_CERT_FILE || 'localhost.crt'
const keyFile = env.VITE_KEY_FILE || 'localhost.key'

const keyPath = path.join(certDir, keyFile)
const certPath = path.join(certDir, certFile)
const certExists = fs.existsSync(keyPath) && fs.existsSync(certPath)

// The API paths are same-origin, so the dev server forwards them to the local Traefik gateway as the gateway's own origin
const gateway = 'https://localhost'
const apiProxy = Object.fromEntries(
  ['/api/v1', '/message/v1'].map((prefix) => [
    prefix,
    { target: gateway, changeOrigin: true, secure: false, headers: { origin: gateway } },
  ])
)

// A build packs Phaser from its source, with only the parts the game uses; the dev server takes the whole engine
const engine = {
  resolve: {
    alias: {
      phaser: path.resolve(import.meta.dirname, 'src/game/engine.js'),
      'phaser-src': path.resolve(import.meta.dirname, 'node_modules/phaser/src'),
    },
  },
  // Phaser's own switches: anything but false turns the feature on
  define: {
    'typeof CANVAS_RENDERER': 'false',
    'typeof FEATURE_SOUND': 'false',
    'typeof PLUGIN_CAMERA3D': 'false',
    'typeof PLUGIN_FBINSTANT': 'false',
    'typeof WEBGL_DEBUG': 'false',
    'typeof WEBGL_RENDERER': 'true',
  },
}

export default defineConfig(({ command, mode }) => ({
  ...(command === 'build' ? engine : {}),
  plugins: [vue(), siteHtml],
  build: {
    // Disable source maps in production to prevent source code exposure
    // Enable for development and staging for debugging
    sourcemap: mode !== 'production',
    // A font inlined into the CSS downloads with it even when its unicode-range never matches
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
  },
  server: {
    port: 8080,
    host: true,
    https: certExists
      ? {
          key: fs.readFileSync(keyPath),
          cert: fs.readFileSync(certPath),
        }
      : undefined,
    proxy: apiProxy,
  },
}))
