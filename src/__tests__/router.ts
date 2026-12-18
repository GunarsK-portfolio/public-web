import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router'

// A router already at `path`, for components that link or read the route; any other path renders nothing
export const routerAt = async (path: string, routes: RouteRecordRaw[] = []) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [...routes, { path: '/:pathMatch(.*)*', component: { template: '<div />' } }],
  })
  await router.push(path)
  return router
}
