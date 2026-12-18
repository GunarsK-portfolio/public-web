import axios from 'axios'
import { env } from '../config/env'
import type { PortfolioApi } from '../types/api'

const createClient = (baseURL = '') => axios.create({ baseURL, timeout: 30_000 })
const client = createClient(env.apiUrl)
const messageClient = createClient(env.messageApiUrl)

const get = async <T>(path: string) => (await client.get<T>(path)).data

export const httpApi: PortfolioApi = {
  getProfile: () => get('/profile'),
  getExperience: () => get('/experience'),
  getCertifications: () => get('/certifications'),
  getSkills: () => get('/skills'),
  getProjects: () => get('/projects'),
  getProjectById: (id) => get(`/projects/${id}`),
  getMiniatureThemes: () => get('/miniatures/themes'),
  getMiniatureThemeById: (id) => get(`/miniatures/themes/${id}`),
  getMiniatureById: (id) => get(`/miniatures/projects/${id}`),
  sendContactMessage: async (message) => {
    await messageClient.post('/contact', message)
  },
}
