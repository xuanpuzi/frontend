import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import HomeView from '../pages/HomeView.vue'
import JoinView from '../pages/JoinView.vue'
import LobbyView from '../pages/LobbyView.vue'
import PlayView from '../pages/PlayView.vue'
import ResultView from '../pages/ResultView.vue'
import SpectateView from '../pages/SpectateView.vue'
import { loadSession } from '../utils/storage'

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: HomeView },
  { path: '/join', name: 'join', component: JoinView },
  { path: '/room/:code', name: 'lobby', component: LobbyView },
  { path: '/room/:code/play', name: 'play', component: PlayView },
  { path: '/room/:code/result', name: 'result', component: ResultView },
  { path: '/spectate/:code', name: 'spectate', component: SpectateView },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 })
})

const SEAT_ROUTES = new Set(['lobby', 'play', 'result'])

router.beforeEach((to) => {
  const code = typeof to.params.code === 'string' ? to.params.code : ''
  if (!code || !SEAT_ROUTES.has(String(to.name))) return true
  if (!loadSession(code)) {
    return { name: 'join', query: { code } }
  }
  return true
})
