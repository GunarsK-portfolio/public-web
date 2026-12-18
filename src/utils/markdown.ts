import { marked } from 'marked'
import DOMPurify from 'dompurify'
import type { Mermaid } from 'mermaid'
import { useTheme } from '../composables/useTheme'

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
// Store original diagram sources for re-rendering
const diagramSources = new Map<string, string>()

// Loads mermaid once; the icon pack downloads only when a diagram uses one of its icons
async function loadMermaid() {
  if (!mermaidInstance) {
    mermaidInstance = (await import('mermaid')).default
    mermaidInstance.registerIconPacks([
      { name: 'logos', loader: () => import('@iconify-json/logos').then((m) => m.icons) },
    ])
  }
  return mermaidInstance
}

// Shared rendering logic for mermaid diagrams
async function renderDiagrams(mermaid: Mermaid) {
  mermaid.initialize({
    startOnLoad: false,
    theme: useTheme().theme.value === 'dark' ? 'dark' : 'default',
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
    const mermaid = await loadMermaid()

    // Ids restart at mermaid-0 on every page, so each fresh diagram replaces the stored source
    diagrams.forEach((el) => {
      const source = el.textContent?.trim()
      if (source && !el.hasAttribute('data-processed')) {
        diagramSources.set(el.id, source)
      }
    })

    await renderDiagrams(mermaid)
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
