import { createMemoryHistory, createRouter } from 'vue-router'
import { routes } from '../router/routes'

const Blank = { template: '<div />' }

// The app's routes, each rendering nothing, with no page open yet
export const blankRouter = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: routes.map((route) => ({ ...route, component: Blank })),
  })

// The same already at `path`, for components that link or read the route
export const routerAt = async (path: string) => {
  const router = blankRouter()
  await router.push(path)
  return router
}
