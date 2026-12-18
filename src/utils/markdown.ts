import { marked } from 'marked'
import DOMPurify from 'dompurify'
import type { Mermaid } from 'mermaid'
import { getStoredTheme, THEMES } from '../composables/useTheme'

// Custom renderer for mermaid code blocks
const renderer = new marked.Renderer()
const originalCodeRenderer = renderer.code.bind(renderer)

let mermaidCounter = 0

renderer.code = function (token) {
  if (token.lang === 'mermaid') {
    const id = `mermaid-${mermaidCounter++}`
    return `<div class="mermaid-container"><pre class="mermaid" id="${id}">${token.text}</pre></div>`
  }
  return originalCodeRenderer(token)
}

// Configure marked for safe rendering
marked.setOptions({
  breaks: true,
  gfm: true,
  renderer,
})

// Renders markdown to sanitized HTML
export function renderMarkdown(markdown: string | null | undefined) {
  if (!markdown) return ''
  mermaidCounter = 0 // Reset counter for each render
  return DOMPurify.sanitize(marked.parse(markdown, { async: false }))
}

// Lazy-loaded mermaid instance
let mermaidInstance: Mermaid | null = null
let iconsRegistered = false
// Store original diagram sources for re-rendering
const diagramSources = new Map<string, string>()

// Mermaid theme for the current app theme
function getMermaidTheme() {
  return getStoredTheme() === THEMES.DARK ? 'dark' : 'default'
}

// Registers icon packs for mermaid diagrams
async function registerIcons(mermaid: Mermaid) {
  if (iconsRegistered) return

  try {
    const logos = await import('@iconify-json/logos')
    mermaid.registerIconPacks([
      {
        name: logos.icons.prefix,
        icons: logos.icons,
      },
    ])
    iconsRegistered = true
  } catch (error) {
    console.warn('Failed to register mermaid icons:', error)
  }
}

// Shared rendering logic for mermaid diagrams
async function renderDiagrams(mermaid: Mermaid) {
  await registerIcons(mermaid)

  mermaid.initialize({
    startOnLoad: false,
    theme: getMermaidTheme(),
    securityLevel: 'strict',
    fontFamily: 'inherit',
  })

  await mermaid.run({
    querySelector: '.mermaid',
  })
}

// Lazy-loads mermaid and renders the diagrams in the DOM; call after the markdown is mounted
export async function initMermaidDiagrams() {
  const diagrams = document.querySelectorAll('.mermaid')
  if (!diagrams.length) return

  try {
    // Lazy load mermaid only when needed
    mermaidInstance ??= (await import('mermaid')).default

    // Store original sources before first render
    diagrams.forEach((el) => {
      const source = el.textContent?.trim()
      if (!diagramSources.has(el.id) && source) {
        diagramSources.set(el.id, source)
      }
    })

    await renderDiagrams(mermaidInstance)
  } catch (error) {
    console.error('Mermaid rendering error:', error)
  }
}

// Re-renders the mermaid diagrams with the current theme; call when the theme changes
export async function refreshMermaidTheme() {
  const diagrams = document.querySelectorAll('.mermaid')
  if (!diagrams.length || !mermaidInstance) return

  try {
    // Restore original sources and clear rendered SVGs
    diagrams.forEach((el) => {
      const source = diagramSources.get(el.id)
      if (source) {
        el.removeAttribute('data-processed')
        el.textContent = source
      }
    })

    await renderDiagrams(mermaidInstance)
  } catch (error) {
    console.error('Mermaid theme refresh error:', error)
  }
}
