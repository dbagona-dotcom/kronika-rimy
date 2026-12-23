import { defineRouter } from '#q-app/wrappers'
import {
  createRouter,
  createMemoryHistory,
  createWebHistory,
  createWebHashHistory,
  START_LOCATION,
} from 'vue-router'
import routes from './routes'
import { nactiKapitolu } from 'src/composables/kapitolyData'
import { kapitolaPo } from 'src/composables/seznamKapitol'

export default defineRouter((/* { store, ssrContext } */) => {
  const createHistory = process.env.SERVER
    ? createMemoryHistory
    : process.env.VUE_ROUTER_MODE === 'history'
      ? createWebHistory
      : createWebHashHistory

  const Router = createRouter({
    // První stránka je už vidět z hotového HTML, čtenář na ní mohl popojet
    scrollBehavior: (to, from) => (from === START_LOCATION ? false : { left: 0, top: 0 }),
    routes,
    history: createHistory(process.env.VUE_ROUTER_BASE),
  })

  // Text kapitoly je připravený dřív, než se stránka ukáže
  Router.beforeResolve(async (to) => {
    if (to.path.startsWith('/kapitola/'))
      await nactiKapitolu(to.params.id, kapitolaPo(to.params.id))
  })

  Router.afterEach((to) => {
    if (process.env.SERVER) return
    if (typeof window.gtag !== 'undefined') {
      window.gtag('event', 'page_view', {
        page_path: to.fullPath,
        page_title: document.title,
      })
    }
  })

  return Router
})
