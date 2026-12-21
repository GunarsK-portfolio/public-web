import axios from 'axios'
import type { PortfolioApi } from '../types/api'

// Without mock data the app needs both API paths
if (import.meta.env.VITE_USE_MOCK_DATA !== 'true') {
  const missing = (['VITE_API_URL', 'VITE_MESSAGE_API_URL'] as const).filter(
    (key) => !import.meta.env[key]
  )
  if (missing.length > 0) {
    throw new Error(
      `Missing environment variables: ${missing.join(', ')}. Set VITE_USE_MOCK_DATA=true to use mock data instead.`
    )
  }
}

const createClient = (baseURL = '') => axios.create({ baseURL, timeout: 30_000 })
const client = createClient(import.meta.env.VITE_API_URL)
const messageClient = createClient(import.meta.env.VITE_MESSAGE_API_URL)

const get = async <T>(path: string) => (await client.get<T>(path)).data

export const httpApi: PortfolioApi = {
  getProfile: () => get('/profile'),
  getExperience: () => get('/experience'),
  getCertifications: () => get('/certifications'),
  getSkills: () => get('/skills'),
  getProjects: () => get('/projects'),
  getProjectBySlug: (slug) => get(`/projects/${encodeURIComponent(slug)}`),
  getMiniatureThemes: () => get('/miniatures/themes'),
  getMiniatureThemeById: (id) => get(`/miniatures/themes/${encodeURIComponent(id)}`),
  getMiniatureById: (id) => get(`/miniatures/projects/${encodeURIComponent(id)}`),
  sendContactMessage: async (message) => {
    await messageClient.post('/contact', message)
  },
}
