import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import MarkdownContent from './MarkdownContent.vue'
import { useTheme } from '../../composables/useTheme'

const { initialize, run } = vi.hoisted(() => ({ initialize: vi.fn(), run: vi.fn() }))

vi.mock('mermaid', () => ({ default: { initialize, run, registerIconPacks: vi.fn() } }))

describe('MarkdownContent', () => {
  it('renders the markdown without scripts or handlers', () => {
    const wrapper = mount(MarkdownContent, {
      props: { source: '**Bold** <script>alert(1)</script><img src="x" onerror="alert(1)">' },
    })
    expect(wrapper.get('strong').text()).toBe('Bold')
    expect(wrapper.find('script').exists()).toBe(false)
    expect(wrapper.get('img').attributes('onerror')).toBeUndefined()
  })

  it('makes every block that can scroll sideways reachable by keyboard', () => {
    const wrapper = mount(MarkdownContent, {
      props: { source: '```js\nconst a = 1\n```\n\n```mermaid\nflowchart LR\n  a --> b\n```' },
    })
    expect(wrapper.findAll('pre').map((pre) => pre.attributes('tabindex'))).toEqual(['0', '0'])
  })

  it('draws its diagrams, and draws them again from their source in the other theme', async () => {
    const source = 'flowchart LR\n  a["List<int>"] --> b[Line one<br/>Line two]'
    const wrapper = mount(MarkdownContent, {
      props: { source: `\`\`\`mermaid\n${source}\n\`\`\`` },
      attachTo: document.body,
    })
    const diagram = wrapper.get('.mermaid').element

    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(1))
    expect(initialize).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'default' }))
    expect(run).toHaveBeenLastCalledWith(expect.objectContaining({ nodes: [diagram] }))

    // What mermaid leaves behind
    diagram.setAttribute('data-processed', 'true')
    diagram.innerHTML = '<svg></svg>'

    useTheme().toggleTheme()
    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(2))
    expect(initialize).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'dark' }))
    expect(diagram.hasAttribute('data-processed')).toBe(false)
    expect(diagram.textContent).toBe(source)
    wrapper.unmount()
  })

  it.each([
    { what: 'reloads the page', place: 'main', leaves: false, reloads: 1 },
    { what: 'leaves alone a visitor who has left', place: 'main', leaves: true, reloads: 0 },
    { what: 'keeps the run of a game that shows it', place: 'dialog', leaves: false, reloads: 0 },
  ])('$what when the diagram library does not load', async ({ place, leaves, reloads }) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const reloadForMissingChunk = vi.fn()
    vi.doMock('../../utils/missingChunk', () => ({ reloadForMissingChunk }))
    vi.doMock('mermaid', () => {
      throw new Error('Failed to fetch mermaid.js')
    })
    vi.resetModules()
    const { default: Fresh } = await import('./MarkdownContent.vue')
    const parent = document.createElement(place)
    document.body.append(parent)
    const wrapper = mount(Fresh, {
      props: { source: '```mermaid\nflowchart LR\n  a --> b\n```' },
      attachTo: parent,
    })
    if (leaves) wrapper.unmount()
    await vi.waitFor(() => expect(log).toHaveBeenCalled())
    expect(reloadForMissingChunk).toHaveBeenCalledTimes(reloads)
    if (!leaves) wrapper.unmount()
    parent.remove()
  })
})
