import { createMemoryHistory, createRouter } from 'vue-router'
import { routes } from '../router/routes'

const Blank = { template: '<div />' }

// The app's routes already at `path`, each rendering nothing, for components that link or read the route
export const routerAt = async (path: string) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: routes.map((route) => ({ ...route, component: Blank })),
  })
  await router.push(path)
  return router
}
