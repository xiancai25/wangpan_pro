import { PageEnum } from '@/enums/pageEnum'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createRouterGuards } from './router-guards'
import settingroutes from './modules/settings'
import homeroutes from './modules/home'
import shareroutes from './modules/share'
import airoutes from './modules/ai'
// const modules = import.meta.globEager('./modules/**/*.js')

const routeModuleList = [...settingroutes, ...homeroutes, ...shareroutes, ...airoutes]

// Object.keys(modules).forEach((key) => {
//   const mod = modules[key].default || {}
//   const modList = Array.isArray(mod) ? [...mod] : [mod]
//   routeModuleList.push(...modList)
// })

// function sortRoute(a, b) {
//   return (a.meta?.sort || 0) - (b.meta?.sort || 0)
// }

// routeModuleList.sort(sortRoute)

// 根路由
export const RootRoute = {
  path: '/',
  name: 'Root',
  redirect: PageEnum.BASE_HOME,
  meta: {
    title: 'Root'
  }
}

// 登录路由
export const LoginRoute = {
  path: '/login',
  name: 'Login',
  component: () => import('@/views/Login.vue'),
  meta: {
    title: '登录'
  }
}

export const PublicShareRoute = {
  path: '/share-link/:shareId',
  name: 'PublicShare',
  component: () => import('@/views/share/public.vue'),
  meta: {
    title: '分享访问',
    ignoreAuth: true
  }
}

export const menuRoute = [...routeModuleList]

export const constantRouter = [LoginRoute, PublicShareRoute, RootRoute, ...routeModuleList]

const router = createRouter({
  history: createWebHashHistory(''),
  routes: constantRouter,
  strict: true,
  scrollBehavior: () => ({ left: 0, top: 0 })
})

export function setupRouter(app) {
  app.use(router)
  createRouterGuards(router)
}

export default router
//hash:基于浏览器的hashchange事件，‘#’后面的内容变化不会向服务器发送请求
//history:基于pushstate()和replacestate()，不会向服务器发请求。但如果直接改变url会发请求
//beforeenter
// beforeRouteEnter (to, from, next) {
//   // ...
// }
// beforeRouteLeave (to, from, next) {
//   // ...
// }