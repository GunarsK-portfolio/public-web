import { createRouter, createWebHistory } from 'vue-router'
import { openPlainVersion } from './plainVersion'
import { routes } from './routes'

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes,
})

router.beforeEach(openPlainVersion)

export default router
