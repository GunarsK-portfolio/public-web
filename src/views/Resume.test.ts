import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { routerAt } from '../__tests__/router'
import { api } from '../services'
import Resume from './Resume.vue'

const stamp = { createdAt: '', updatedAt: '' }

vi.mock('../services', () => ({
  api: {
    getProfile: () =>
      Promise.resolve({
        id: 1,
        name: 'Ada Lovelace',
        title: 'Engineer',
        bio: 'Writes programs.',
        specialty: 'Analytical engines',
        interests: '',
        email: 'ada@example.com',
        location: 'London',
        github: 'https://github.com/ada',
        ...stamp,
      }),
    getExperience: () =>
      Promise.resolve([
        {
          id: 2,
          company: 'B',
          position: 'Lead',
          description: '',
          startDate: '2022-03-01T00:00:00Z',
          isCurrent: true,
          ...stamp,
        },
        {
          id: 1,
          company: 'A',
          position: 'Dev',
          description: '',
          startDate: '2019-02-01T00:00:00Z',
          endDate: '2022-02-28T00:00:00Z',
          isCurrent: false,
          ...stamp,
        },
      ]),
    getProjects: () =>
      Promise.resolve([
        {
          id: 1,
          title: 'Portfolio',
          slug: 'portfolio',
          description: 'This site',
          isOngoing: true,
          featured: true,
          ...stamp,
        },
      ]),
    getSkills: () =>
      Promise.resolve([
        {
          id: 1,
          skill: 'Go',
          skillTypeId: 1,
          skillType: { id: 1, name: 'Backend', displayOrder: 2, ...stamp },
          isVisible: true,
          type: 'Backend',
          ...stamp,
        },
        {
          id: 2,
          skill: 'Vue',
          skillTypeId: 2,
          // public-api leaves out a displayOrder of 0
          skillType: { id: 2, name: 'Frontend', ...stamp },
          isVisible: true,
          type: 'Frontend',
          ...stamp,
        },
      ]),
    getCertifications: vi.fn(() =>
      Promise.resolve([
        { id: 1, name: 'CKA', issuer: 'CNCF', issueDate: '2023-06-01T00:00:00Z', ...stamp },
      ])
    ),
  },
}))

const mountResume = async () => mount(Resume, { global: { plugins: [await routerAt('/resume')] } })

const render = async () => {
  const wrapper = await mountResume()
  await flushPromises()
  return wrapper
}

describe('Resume', () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-18T00:00:00Z'))
  })

  afterAll(() => {
    vi.useRealTimers()
  })

  // First: the content is shared module state, so later tests find it loaded
  it('shows the resume once every section has answered, and saves a PDF only once all loaded', async () => {
    let answer = () => {}
    vi.mocked(api.getCertifications)
      .mockRejectedValueOnce(new Error('down'))
      .mockReturnValueOnce(
        new Promise((resolve) => {
          answer = () => resolve([])
        })
      )
    const wrapper = await mountResume()
    const save = () => wrapper.get('.resume__bar button').element as HTMLButtonElement
    expect(save().disabled).toBe(true)
    expect(wrapper.find('article').exists()).toBe(false)

    await flushPromises()
    expect(wrapper.get('h1').text()).toBe('Ada Lovelace')
    expect(save().disabled).toBe(true)

    await wrapper.get('[role="alert"] button').trigger('click')
    expect(wrapper.get('article [role="status"]').text()).toBe('Loading certifications')
    expect(save().disabled).toBe(true)

    answer()
    await flushPromises()
    expect(save().disabled).toBe(false)
  })

  it('shows the name, then contact links, then the filled fields and the bio', async () => {
    const wrapper = await render()
    expect(wrapper.get('h1').text()).toBe('Ada Lovelace')
    expect(wrapper.findAll('.resume__contact a').map((link) => link.text())).toEqual([
      'ada@example.com',
      'GitHub',
      'Contact form',
    ])
    expect(wrapper.findAll('.resume__fields dt').map((label) => label.text())).toEqual([
      'Title',
      'Years of experience',
      'Location',
      'Specialty',
    ])
    expect(wrapper.findAll('.resume__fields dd')[1]?.text()).toBe('7')
    expect(wrapper.get('.resume__bio').text()).toBe('Writes programs.')
  })

  it('orders the sections, and the skill types by their display order', async () => {
    const wrapper = await render()
    expect(wrapper.findAll('h2').map((heading) => heading.text())).toEqual([
      'Experience',
      'Projects',
      'Skills',
      'Certifications',
    ])
    expect(wrapper.findAll('.resume__skills dt').map((type) => type.text())).toEqual([
      'Frontend',
      'Backend',
    ])
  })
})
