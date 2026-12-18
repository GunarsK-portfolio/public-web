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

// Fails as public-api does for an unknown id
const notFound = async (error: string): Promise<never> => {
  await delay()
  throw new AxiosError(error, AxiosError.ERR_BAD_REQUEST, undefined, undefined, {
    status: 404,
    statusText: 'Not Found',
    headers: {},
    data: { error },
  } as AxiosResponse)
}

const findById = <T extends { id: number }>(items: T[], id: string) =>
  items.find((item) => item.id === Number(id))

export const mockApi: PortfolioApi = {
  getProfile: () => respond(profile),
  getExperience: () => respond(experience),
  getCertifications: () => respond(certifications),
  getSkills: () => respond(skills),
  getProjects: () => respond(projects),
  getProjectById: (id) => {
    const project = findById(projects, id)
    return project ? respond(project) : notFound('project not found')
  },
  getMiniatureThemes: () => respond(themes),
  getMiniatureThemeById: (id) => {
    const theme = findById(themes, id)
    if (!theme) return notFound('miniature theme not found')
    return respond({ ...theme, miniatures: miniatures.filter((m) => m.themeId === theme.id) })
  },
  getMiniatureById: (id) => {
    const miniature = findById(miniatures, id)
    if (!miniature) return notFound('miniature project not found')
    const theme = themes.find((t) => t.id === miniature.themeId)
    return respond(theme ? { ...miniature, theme } : miniature)
  },
  sendContactMessage: async () => {
    await delay()
  },
}
