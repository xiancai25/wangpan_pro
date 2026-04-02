// axios配置  可自行根据项目进行更改，只需更改该文件即可，其他文件可以不动
import { ContentTypeEnum, RequestEnum, ResultEnum } from '@/enums/httpEnum'
import { PageEnum } from '@/enums/pageEnum'
import router from '@/router'
import VueCookie from 'vue-cookies'
import { isString, isUrl } from '@/utils/is'
import { formatRequestDate, joinTimestamp } from './helper'
import { setObjToUrlParams } from '@/utils/urlUtils'
// import { useUserStoreWidthOut } from '@/store/modules/user';
import axios from 'axios'
import { VAxios } from './Axios'
import { deepMerge } from '@/utils'
import { checkStatus } from './checkStatus'
import { ElMessageBox, ElMessage } from 'element-plus'
import { useGlobalSetting } from '@/hooks/setting'
import { getAccessToken, getRefreshToken, setAccessToken, setRefreshToken, clearTokens, isTokenExpiringSoon } from '@/utils/auth'
import { refreshToken as refreshTokenApi } from '@/api/user'
import { createOfflineSubmitManager, shouldQueueOffline } from '@/utils/offlineQueue'

const globSetting = useGlobalSetting()
const urlPrefix = globSetting.urlPrefix || ''

// 是否正在刷新 Token
let isRefreshing = false
// 待重试的请求队列
let requests = []
let offlineSubmitManager = null

/**
 * 刷新 AccessToken
 */
async function refreshAccessToken() {
  if (isRefreshing) {
    // 如果正在刷新，返回一个 Promise，等待刷新完成
    return new Promise((resolve) => {
      requests.push(resolve)
    })
  }
  
  isRefreshing = true
  const refreshTokenValue = getRefreshToken()
  
  if (!refreshTokenValue) {
    // 没有 RefreshToken，跳转登录
    clearTokens()
    const LoginPath = globSetting.publicPath + PageEnum.BASE_LOGIN
    window.location.href = LoginPath
    isRefreshing = false
    return Promise.reject(new Error('未登录'))
  }
  
  try {
    const res = await refreshTokenApi(refreshTokenValue)
    // 假设返回格式：{ accessToken, refreshToken, expireTime }
    const { accessToken, refreshToken: newRefreshToken, expireTime } = res
    
    // 更新 Token
    setAccessToken(accessToken, expireTime)
    if (newRefreshToken) {
      setRefreshToken(newRefreshToken)
    }
    
    // 处理待重试的请求
    requests.forEach(cb => cb(accessToken))
    requests = []
    
    isRefreshing = false
    return accessToken
  } catch (error) {
    // 刷新失败，清除 Token 并跳转登录
    clearTokens()
    const LoginPath = globSetting.publicPath + PageEnum.BASE_LOGIN
    const LoginName = PageEnum.BASE_LOGIN_NAME
    if (router.currentRoute.value?.name !== LoginName) {
      ElMessageBox.alert('登录身份已失效，请重新登录!', '提示', {
        showClose: false,
        confirmButtonText: '确定',
        callback: () => {
          VueCookie.remove('userInfo')
          window.location.href = LoginPath
        }
      })
    }
    requests = []
    isRefreshing = false
    return Promise.reject(error)
  }
}
function debounce(func, wait) 
{
  let timer=null
  return function(...args)
  {
    clearTimeout(timer)
    timer=setTimeout(()=>func.apply(this,args),wait)
  }
}
function throttle(func, wait)
{
  let timer=null
  return function(...args)
  {
    if(!timer)
    {
      timer=setTimeout(()=>{
        func.apply(this,args)
        timer=null
      },wait)
    }
  }
}
/**
 * @description: 数据处理，方便区分多种处理方式
 */
const transform = {
  /**
   * @description: 处理请求数据
   */
  transformRequestData: (res, options) => {
    const {
      isShowMessage = true,
      isShowErrorMessage,
      isShowSuccessMessage,
      successMessageText,
      errorMessageText,
      isTransformResponse,
      isReturnNativeResponse
    } = options
    // 是否返回原生响应头 比如：需要获取响应头时使用该属性
    if (isReturnNativeResponse) {
      return res
    }

    if (!res) {
      throw new Error('请求出错，请稍候重试')
    }

    // 不进行任何处理，直接返回
    // 用于页面代码可能需要直接获取code，data，message这些信息时开启
    if (!isTransformResponse) {
      return res.data
    }

    const { data } = res

    const $dialog = ElMessageBox
    const $message = ElMessage

    if (!data) {
      // return '[HTTP] Request has no return value';
      throw new Error('请求出错，请稍候重试')
    }
    //  这里 code，data，message为 后台统一的字段，需要修改为项目自己的接口返回格式
    const { code, data: result } = data
    const message = data.message || data.msg
    // 请求成功
    const hasSuccess = data && Reflect.has(data, 'code') && code === ResultEnum.SUCCESS
    // 是否显示提示信息
    if (isShowMessage) {
      if (hasSuccess && (successMessageText || isShowSuccessMessage)) {
        // 是否显示自定义信息提示
        $message.success({
          type: 'success',
          message: successMessageText || message || '操作成功！'
        })
      } else if (!hasSuccess && (errorMessageText || isShowErrorMessage)) {
        // 是否显示自定义信息提示
        $message.error(message || errorMessageText || '操作失败！')
      } else if (!hasSuccess && options.errorMessageMode === 'modal') {
        // errorMessageMode=‘custom-modal’的时候会显示modal错误弹窗，而不是消息提示，用于一些比较重要的错误
        $dialog.alert(message, '提示', {
          confirmButtonText: '确定'
        })
      }
    }

    // 接口请求成功，直接返回结果
    if (code === ResultEnum.SUCCESS) {
      return result
    }
    // 接口请求错误，统一提示错误信息 这里逻辑可以根据项目进行修改
    let errMsg = message || '请求失败'
    switch (code) {
      // 请求失败
      case ResultEnum.BUSSINESS_ERROR:
      case ResultEnum.SYSTEM_ERROR:
      case ResultEnum.PARAM_INVALID:
      case ResultEnum.OUT_OF_SPACE:
      case RequestEnum.PARAM_INVALID:
        $message.error(errMsg)
        break
      case ResultEnum.TOKEN_TIMEOUT: {
        // Token 过期，尝试刷新（这里不直接跳转，由响应拦截器处理）
        // 如果刷新失败，响应拦截器会处理跳转
        break
      }
    }
    throw new Error(errMsg)
  },

  // 请求之前处理config
  beforeRequestHook: (config, options) => {
    const { apiUrl, joinPrefix, joinParamsToUrl, formatDate, joinTime = true, urlPrefix } = options

    const isUrlStr = isUrl(config.url)

    if (!isUrlStr && joinPrefix) {
      config.url = `${urlPrefix}${config.url}`
    }

    if (!isUrlStr && apiUrl && isString(apiUrl)) {
      config.url = `${apiUrl}${config.url}`
    }
    const params = config.params || {}
    const data = config.data || false
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData
    if (config.method?.toUpperCase() === RequestEnum.GET) {
      if (!isString(params)) {
        // 给 get 请求加上时间戳参数，避免从缓存中拿数据。
        config.params = Object.assign(params || {}, joinTimestamp(joinTime, false))
      } else {
        // 兼容restful风格
        config.url = config.url + params + `${joinTimestamp(joinTime, true)}`
        config.params = undefined
      }
    } else {
      if (!isString(params)) {
        if (isFormData) {
          config.data = data
          config.params = undefined
          return config
        }
        formatDate && formatRequestDate(params)
        if (Reflect.has(config, 'data') && config.data && Object.keys(config.data).length > 0) {
          config.data = data
          config.params = params
        } else {
          config.data = params
          config.params = undefined
        }
        if (joinParamsToUrl) {
          config.url = setObjToUrlParams(config.url, Object.assign({}, config.params, config.data))
        }
      } else {
        // 兼容restful风格
        config.url = config.url + params
        config.params = undefined
      }
    }
    return config
  },

  /**
   * @description: 请求拦截器处理
   */
  requestInterceptors: async (config, options) => {
    // 检查 Token 是否即将过期，提前刷新（排除刷新 Token 的请求）
    if (config.url !== '/refreshToken' && isTokenExpiringSoon()) {
      try {
        await refreshAccessToken()
      } catch (error) {
        // 刷新失败，请求会被后续的错误处理拦截
        console.error('Token 刷新失败:', error)
      }
    }
    
    // 获取 AccessToken
    const token = getAccessToken()
    if (token && config?.requestOptions?.withToken !== false) {
      // jwt token
      config.headers.Authorization = options.authenticationScheme
        ? `${options.authenticationScheme} ${token}`
        : `Bearer ${token}`
    }
    return config
  },

  /**
   * @description: 响应错误处理
   */
  responseInterceptorsCatch: async (error) => {
    const $dialog = ElMessageBox
    const $message = ElMessage
    const { response, code, message, config } = error || {}
    // TODO 此处要根据后端接口返回格式修改
    const msg = response && response.data && response.data.message ? response.data.message : ''
    const err = error.toString()

    if (offlineSubmitManager && shouldQueueOffline(config, error)) {
      const queued = await offlineSubmitManager.enqueue(config)
      if (queued) {
        $message.warning('网络异常，提交已离线保存，联网后会自动重试')
        return Promise.reject(new Error('请求已加入离线队列'))
      }
    }
    
    // Token 过期，尝试无感刷新
    if (response?.status === 401 || response?.data?.code === ResultEnum.TOKEN_TIMEOUT) {
      // 排除刷新 Token 的请求，避免死循环
      if (config?.url === '/refreshToken') {
        // 刷新 Token 失败，跳转登录
        clearTokens()
        const LoginPath = globSetting.publicPath + PageEnum.BASE_LOGIN
        const LoginName = PageEnum.BASE_LOGIN_NAME
        if (router.currentRoute.value?.name !== LoginName) {
          $dialog.alert('登录身份已失效，请重新登录!', '提示', {
            showClose: false,
            confirmButtonText: '确定',
            callback: () => {
              VueCookie.remove('userInfo')
              window.location.href = LoginPath
            }
          })
        }
        return Promise.reject(error)
      }
      
      // 如果正在刷新，将请求加入队列
      if (isRefreshing) {
        return new Promise((resolve) => {
          requests.push((newToken) => {
            // 使用新 Token 重试请求
            config.headers.Authorization = `Bearer ${newToken}`
            resolve(axios.request(config))
          })
        })
      }
      
      try {
        // 刷新 Token
        const newToken = await refreshAccessToken()
        
        // 使用新 Token 重试原请求
        config.headers.Authorization = `Bearer ${newToken}`
        return axios.request(config)
      } catch (refreshError) {
        // 刷新失败，跳转登录
        clearTokens()
        const LoginPath = globSetting.publicPath + PageEnum.BASE_LOGIN
        const LoginName = PageEnum.BASE_LOGIN_NAME
        if (router.currentRoute.value?.name !== LoginName) {
          $dialog.alert('登录身份已失效，请重新登录!', '提示', {
            showClose: false,
            confirmButtonText: '确定',
            callback: () => {
              VueCookie.remove('userInfo')
              window.location.href = LoginPath
            }
          })
        }
        return Promise.reject(refreshError)
      }
    }
    
    try {
      if (code === 'ECONNABORTED' && message.indexOf('timeout') !== -1) {
        $message.error('接口请求超时，请刷新页面重试!')
        return Promise.reject(error)
      }
      if (err && err.includes('Network Error')) {
        $dialog.alert('请检查您的网络连接是否正常', '网络异常', {
          confirmButtonText: '确定',
          closeOnClickModal: false,
          closeOnPressEscape: false,
          showClose: false
        })
        return Promise.reject(error)
      }
    } catch (error) {
      throw new Error(error)
    }
    // 请求是否被取消
    const isCancel = axios.isCancel(error)
    if (!isCancel) {
      checkStatus(error.response && error.response.status, msg)
    } else {
      console.log(error, '请求被取消！')
    }
    //return Promise.reject(error);
    return Promise.reject(response?.data)
  }
}

function createAxios(opt) {
  return new VAxios(
    deepMerge(
      {
        timeout: 10 * 1000,
        authenticationScheme: '',
        // 接口前缀
        prefixUrl: urlPrefix,
        headers: { 'Content-Type': ContentTypeEnum.JSON },
        // 数据处理方式
        transform,
        // 配置项，下面的选项都可以在独立的接口请求中覆盖
        requestOptions: {
          // 默认将prefix 添加到url
          joinPrefix: true,
          // 是否返回原生响应头 比如：需要获取响应头时使用该属性
          isReturnNativeResponse: false,
          // 需要对返回数据进行处理
          isTransformResponse: true,
          // post请求的时候添加参数到url
          joinParamsToUrl: false,
          // 格式化提交参数时间
          formatDate: true,
          // 消息提示类型
          errorMessageMode: 'none',
          // 接口地址
          apiUrl: globSetting.apiUrl,
          // 接口拼接地址
          urlPrefix: urlPrefix,
          //  是否加入时间戳
          joinTime: true,
          // 忽略重复请求
          ignoreCancelToken: true,
          // 是否携带token（默认携带）
          withToken: true,
          // 是否启用离线提交队列
          enableOfflineQueue: true
        },
        withCredentials: false
      },
      opt || {}
    )
  )
}

export const http = createAxios()

offlineSubmitManager = createOfflineSubmitManager({
  maxEntries: 300,
  sender: (config) => {
    return http.getAxios().request(config)
  }
})
offlineSubmitManager.start()
