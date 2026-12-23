import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ada, stamp } from '../../__tests__/content'
import { press } from '../../__tests__/dom'
import { routerAt } from '../../__tests__/router'
import type { PanelId } from '../../game/world/level'
import type { Project } from '../../types/api'

const project = (id: number, slug: string, rest: Partial<Project> = {}): Project => ({
  id,
  slug,
  title: `The ${slug}`,
  description: `About the ${slug}`,
  longDescription: `The story of the ${slug}, with a [link](https://example.com)`,
  isOngoing: false,
  featured: true,
  ...stamp,
  ...rest,
})

const answers = {
  getProfile: vi.fn(() => Promise.resolve(ada)),
  getExperience: () =>
    Promise.resolve([{ id: 1, position: 'Dev', company: 'A', startDate: '2019-02-01' }]),
  getSkills: () => Promise.resolve([{ id: 1, skill: 'Go', skillTypeId: 1, type: 'Backend' }]),
  getCertifications: () => Promise.resolve([{ id: 1, name: 'CKA', issuer: 'CNCF' }]),
  getProjects: vi.fn(() =>
    Promise.resolve([
      project(1, 'shop'),
      project(2, 'tool', { featured: false }),
      project(3, 'portfolio', { githubUrl: 'https://github.com/ada/portfolio' }),
    ])
  ),
}

// The content is shared for as long as its module lives, so each test loads it anew
const render = async (content: PanelId, chest?: number) => {
  vi.resetModules()
  vi.doMock('../../services', () => ({ api: answers }))
  const { default: PortfolioPanel } = await import('./PortfolioPanel.vue')
  const wrapper = mount(PortfolioPanel, {
    props: { content, project: chest },
    global: { plugins: [await routerAt('/')] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

type Wrapper = Awaited<ReturnType<typeof render>>

const titleOf = (wrapper: Wrapper) => wrapper.get('.app-dialog__head h2').text()
const linksOf = (wrapper: Wrapper) => wrapper.findAll('a').map((link) => link.attributes('href'))

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('PortfolioPanel', () => {
  it.each<[PanelId, string, string[]]>([
    ['intro', 'Who I am', ['Ada Lovelace', 'Engineer', 'London']],
    ['about', 'About me', ['Writes programs.']],
    ['skills', 'Skills', ['Backend', 'Go']],
    ['experience', 'Experience', ['Dev']],
    ['certifications', 'Certifications', ['CKA']],
    ['built', 'How this was built', ['The story of the portfolio']],
  ])('shows %s', async (content, title, texts) => {
    const wrapper = await render(content)
    expect(wrapper.get('dialog').element.open).toBe(true)
    expect(titleOf(wrapper)).toBe(title)
    for (const text of texts) expect(wrapper.text()).toContain(text)
    wrapper.unmount()
  })

  it('shows every way to get in touch at the hoard', async () => {
    const wrapper = await render('contact')
    expect(titleOf(wrapper)).toBe('Get in touch')
    expect(linksOf(wrapper)).toEqual([
      'mailto:ada@example.com',
      'https://github.com/ada',
      '/contact',
    ])
    await press(wrapper, 'New run')
    expect(wrapper.emitted('newRun')).toHaveLength(1)
    wrapper.unmount()
  })

  it('shows the chest its own featured project, and the case study in the same panel', async () => {
    const wrapper = await render('project', 1)
    expect(titleOf(wrapper)).toBe('The portfolio')
    expect(wrapper.text()).toContain('About the portfolio')
    expect(wrapper.text()).not.toContain('The story')

    const dialog = wrapper.get('dialog').element
    dialog.scrollTop = 80
    await press(wrapper, 'Read the case study')
    expect(dialog.scrollTop).toBe(0)
    expect(titleOf(wrapper)).toBe('The portfolio')
    expect(wrapper.text()).toContain('The story of the portfolio')
    expect(linksOf(wrapper)).toContain('https://github.com/ada/portfolio')
    expect(dialog.contains(document.activeElement)).toBe(true)
    wrapper.unmount()
  })

  it('leads to the projects from a chest without one, and from the shelf to the miniatures', async () => {
    const chest = await render('project', 2)
    expect(titleOf(chest)).toBe('Projects')
    expect(linksOf(chest)).toEqual(['/projects'])
    chest.unmount()

    const shelf = await render('miniatures')
    expect(titleOf(shelf)).toBe('Miniatures')
    expect(linksOf(shelf)).toEqual(['/miniatures'])
    shelf.unmount()
  })

  it('opens every link in a new tab, those in a text too', async () => {
    const chest = await render('project', 2)
    await chest.get('a').trigger('click')
    expect(chest.get('a').attributes('target')).toBe('_blank')
    chest.unmount()

    const table = await render('built')
    await table.get('.markdown-content a').trigger('click')
    expect(table.get('.markdown-content a').attributes('target')).toBe('_blank')

    // As a diagram draws one
    const drawn = document.createElementNS('http://www.w3.org/2000/svg', 'a')
    table.get('.markdown-content').element.append(drawn)
    drawn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(drawn.getAttribute('target')).toBe('_blank')
    table.unmount()

    const hoard = await render('contact')
    await hoard.get('a[href^="mailto:"]').trigger('click')
    expect(hoard.get('a[href^="mailto:"]').attributes('target')).toBeUndefined()
    hoard.unmount()
  })

  it('says what did not load, and loads it again', async () => {
    answers.getProfile.mockRejectedValueOnce(new Error('down'))
    const wrapper = await render('about')
    expect(wrapper.get('[role="alert"]').text()).toContain('Could not load profile')
    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Writes programs.')
    wrapper.unmount()
  })

  it('tells when it closes', async () => {
    const wrapper = await render('about')
    await wrapper.get('button[aria-label="Close"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })
})
