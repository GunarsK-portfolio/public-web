import { marked } from 'marked'
import DOMPurify from 'dompurify'
import type { Mermaid } from 'mermaid'
import { useTheme } from '../composables/useTheme'
import { reloadForMissingChunk } from './missingChunk'

// Custom renderer for code and mermaid blocks
const renderer = new marked.Renderer()
const originalCodeRenderer = renderer.code.bind(renderer)

// Escaped like marked's own code blocks, so the page keeps the diagram source as written
const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// Every block scrolls sideways when wider than the page, so each takes keyboard focus
renderer.code = (token) => {
  if (token.lang === 'mermaid') {
    return `<pre class="mermaid" tabindex="0">${escapeHtml(token.text)}</pre>`
  }
  return originalCodeRenderer(token).replace('<pre>', '<pre tabindex="0">')
}

// A single line break stays a break, GitHub's syntax is on, and code goes through the renderer above
marked.setOptions({
  breaks: true,
  gfm: true,
  renderer,
})

// Renders markdown to sanitized HTML
export const renderMarkdown = (markdown: string) =>
  DOMPurify.sanitize(marked.parse(markdown, { async: false }))

// Lazy-loaded mermaid instance
let mermaidInstance: Mermaid | null = null
// Each diagram's source, kept to draw it again in another theme
const diagramSources = new WeakMap<Element, string>()
// Draws run one at a time, since mermaid's settings are global
let drawing = Promise.resolve()

// Loads mermaid once; the icon pack downloads only when a diagram uses one of its icons
const loadMermaid = async () => {
  if (!mermaidInstance) {
    mermaidInstance = (await import('mermaid')).default
    mermaidInstance.registerIconPacks([
      { name: 'logos', loader: () => import('@iconify-json/logos').then((m) => m.icons) },
    ])
  }
  return mermaidInstance
}

const draw = async (root: HTMLElement) => {
  const diagrams = [...root.querySelectorAll<HTMLElement>('.mermaid')]
  if (!diagrams.length) return

  try {
    const mermaid = await loadMermaid().catch((error: Error) => {
      // The game shows its texts in a dialog, and a reload would end the run
      if (root.isConnected && !root.closest('dialog')) reloadForMissingChunk(error)
      throw error
    })
    // The visitor may have left the page while mermaid loaded
    if (!root.isConnected) return
    for (const diagram of diagrams) {
      const source = diagramSources.get(diagram)
      if (source === undefined) {
        diagramSources.set(diagram, diagram.textContent ?? '')
      } else {
        // Holds its height while it redraws, so nothing below it jumps
        diagram.style.minHeight = `${diagram.offsetHeight}px`
        diagram.removeAttribute('data-processed')
        diagram.textContent = source
      }
    }
    mermaid.initialize({
      startOnLoad: false,
      theme: useTheme().theme.value === 'dark' ? 'dark' : 'default',
      securityLevel: 'strict',
      fontFamily: 'inherit',
    })
    await mermaid.run({
      nodes: diagrams,
      // Kept at full size, so a wide diagram scrolls on a phone instead of shrinking past reading
      postRenderCallback: (id) => {
        const svg = root.querySelector<SVGElement>(`#${CSS.escape(id)}`)
        if (svg) svg.style.minWidth = svg.style.maxWidth
      },
    })
  } catch (error) {
    console.error('Mermaid rendering error:', error)
  } finally {
    for (const diagram of diagrams) diagram.style.removeProperty('min-height')
  }
}

// Draws the diagrams inside root in the current theme; call once the markdown is mounted and when the theme changes
export const drawDiagrams = (root: HTMLElement) => (drawing = drawing.then(() => draw(root)))
