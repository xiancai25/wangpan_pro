import { PageEnum } from '@/enums/pageEnum'
import { createRouter, createWebHashHistory, onBeforeRouteUpdate } from 'vue-router'
import { createRouterGuards } from './router-guards'
import settingroutes from './modules/settings'
import homeroutes from './modules/home'
import shareroutes from './modules/share'
// const modules = import.meta.globEager('./modules/**/*.js')

const routeModuleList = [...settingroutes,...homeroutes,...shareroutes]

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

export const menuRoute = [...routeModuleList]

export const constantRouter = [LoginRoute, RootRoute, ...routeModuleList]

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
function clonedeep(obj)
{
  if(typeof obj!=='object'||obj===null)
  {
    return obj
  }
  let res=Array.isArray(obj)? []:{}
  for(let i in obj)
  {
    if(obj.hasownProperty(i))
    {
      res[obj]=clonedeep(obj[i])
    }
  }
}