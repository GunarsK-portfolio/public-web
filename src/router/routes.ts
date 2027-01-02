import type { RouteRecordSingleView } from 'vue-router'
import { BOSS_KINDS } from '../game/world/bosses'
import Resume from '../views/Resume.vue'

declare module 'vue-router' {
  interface RouteMeta {
    // The page's name in its header, the nav, back links and the tab; a page about one item shows the item's own
    title: string
  }
}

export const routes: RouteRecordSingleView[] = [
  {
    // public/theme.js opens /resume instead for whoever chose the plain version
    path: '/',
    name: 'Play',
    component: () => import('../views/Play.vue'),
    meta: { title: 'Play the dungeon' },
  },
  {
    path: '/resume',
    name: 'Resume',
    component: Resume,
    meta: { title: 'Resume' },
  },
  {
    path: '/miniatures',
    name: 'Miniatures',
    component: () => import('../views/Miniatures.vue'),
    meta: { title: 'Miniatures' },
  },
  {
    path: '/miniatures/themes/:id',
    name: 'MiniatureTheme',
    component: () => import('../views/MiniatureTheme.vue'),
    meta: { title: 'Miniature theme' },
  },
  {
    path: '/miniatures/projects/:id',
    name: 'MiniatureProject',
    component: () => import('../views/MiniatureProject.vue'),
    meta: { title: 'Miniature' },
  },
  {
    // Any other id is no page
    path: `/bosses/:id(${BOSS_KINDS.join('|')})?`,
    name: 'Bosses',
    component: () => import('../views/Bosses.vue'),
    meta: { title: 'Bosses' },
  },
  {
    path: '/contact',
    name: 'Contact',
    component: () => import('../views/Contact.vue'),
    meta: { title: 'Contact' },
  },
  {
    path: '/projects',
    name: 'Projects',
    component: () => import('../views/Projects.vue'),
    meta: { title: 'Projects' },
  },
  {
    path: '/projects/:slug',
    name: 'ProjectDetail',
    component: () => import('../views/ProjectDetail.vue'),
    meta: { title: 'Project' },
  },
  {
    path: '/forbidden',
    name: 'Forbidden',
    component: () => import('../views/ErrorPage.vue'),
    meta: { title: 'Access forbidden' },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('../views/ErrorPage.vue'),
    meta: { title: 'Page not found' },
  },
]
