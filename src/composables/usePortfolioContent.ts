import { api } from '../services'
import { createApiData, useFailureRoute } from './useApiData'

// Shared by every page that shows them, so each is fetched once
const content = {
  profile: createApiData(api.getProfile),
  experience: createApiData(api.getExperience),
  certifications: createApiData(api.getCertifications),
  skills: createApiData(api.getSkills),
  projects: createApiData(api.getProjects),
}

type Content = typeof content

// Loads the parts asked for that are not loaded yet; a failed one loads again on the next use
export const usePortfolioContent = <K extends keyof Content>(...parts: K[]) => {
  const routed = useFailureRoute()
  return Object.fromEntries(
    parts.map((part) => {
      const state = content[part]
      const load = () => state.load(routed)
      if (state.data.value === undefined) void load()
      return [part, { ...state, load }]
    })
  ) as Pick<Content, K>
}
