import { api } from '../services'
import type { Project } from '../types/api'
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

export const featuredOf = (projects: Project[] = []) => projects.filter(({ featured }) => featured)

// Loads the parts asked for, or all, that are not loaded yet; a failed one loads again on the next use
export const usePortfolioContent = <K extends keyof Content = keyof Content>(...parts: K[]) => {
  const routed = useFailureRoute()
  const asked = parts.length ? parts : (Object.keys(content) as K[])
  return Object.fromEntries(
    asked.map((part) => {
      const state = content[part]
      const load = () => state.load(routed)
      if (state.data.value === undefined) void load()
      return [part, { ...state, load }]
    })
  ) as Pick<Content, K>
}
