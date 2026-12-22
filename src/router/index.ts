import { createRouter, createWebHistory } from 'vue-router'
import { recoverFailedLoads } from './recovery'
import { routes } from './routes'

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes,
})

recoverFailedLoads(router)

export default router
