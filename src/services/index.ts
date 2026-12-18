import type { PortfolioApi } from '../types/api'
import { httpApi } from './api'

// The literal comparison lets Vite drop the mock from a build with mocks off
export const api: PortfolioApi =
  import.meta.env.VITE_USE_MOCK_DATA === 'true' ? (await import('../mock')).mockApi : httpApi
