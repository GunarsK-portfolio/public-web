import { AxiosError, type AxiosResponse } from 'axios'
import type { PortfolioApi } from '../types/api'
import { certifications, experience, miniatures, profile, projects, skills, themes } from './data'

// Simulate network delay for realistic behavior
const delay = () => new Promise((resolve) => setTimeout(resolve, 300))

// A copy, so no caller changes the shared data
const respond = async <T>(data: T) => {
  await delay()
  return structuredClone(data)
}

const fail = async (status: number, error: string): Promise<never> => {
  await delay()
  throw new AxiosError(error, AxiosError.ERR_BAD_REQUEST, undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    data: { error },
  } as AxiosResponse)
}

// Fails as public-api does: 400 for an id strconv.ParseInt rejects, 404 for an unknown one
const findById = async <T extends { id: number }>(items: T[], id: string, missing: string) => {
  if (!/^[+-]?\d+$/.test(id)) return fail(400, 'invalid id')
  return items.find((item) => item.id === Number(id)) ?? fail(404, missing)
}

export const mockApi: PortfolioApi = {
  getProfile: () => respond(profile),
  getExperience: () => respond(experience),
  getCertifications: () => respond(certifications),
  getSkills: () => respond(skills),
  getProjects: () => respond(projects),
  getProjectBySlug: async (slug) =>
    respond(projects.find((p) => p.slug === slug) ?? (await fail(404, 'project not found'))),
  getMiniatureThemes: () => respond(themes),
  getMiniatureThemeById: async (id) => {
    const theme = await findById(themes, id, 'miniature theme not found')
    return respond({ ...theme, miniatures: miniatures.filter((m) => m.themeId === theme.id) })
  },
  getMiniatureById: async (id) => {
    const miniature = await findById(miniatures, id, 'miniature project not found')
    const theme = themes.find((t) => t.id === miniature.themeId)
    return respond(theme ? { ...miniature, theme } : miniature)
  },
  sendContactMessage: async () => {
    await delay()
  },
}
