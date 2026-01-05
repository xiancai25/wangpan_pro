import { storage } from './Storage'

const ACCESS_TOKEN_KEY = 'ACCESS_TOKEN'
const REFRESH_TOKEN_KEY = 'REFRESH_TOKEN'
const TOKEN_EXPIRE_TIME = 'TOKEN_EXPIRE_TIME'

/**
 * 获取 AccessToken
 */
export function getAccessToken() {
  return storage.get(ACCESS_TOKEN_KEY, '')
}

/**
 * 设置 AccessToken
 * @param {string} token - AccessToken
 * @param {string|number} expireTime - 过期时间（时间戳或日期字符串）
 */
export function setAccessToken(token, expireTime) {
  storage.set(ACCESS_TOKEN_KEY, token)
  if (expireTime) {
    // 如果是字符串，转换为时间戳
    const expireTimestamp = typeof expireTime === 'string' 
      ? new Date(expireTime).getTime() 
      : expireTime
    storage.set(TOKEN_EXPIRE_TIME, expireTimestamp)
  }
}

/**
 * 获取 RefreshToken
 */
export function getRefreshToken() {
  return storage.getCookie(REFRESH_TOKEN_KEY) || ''
}

/**
 * 设置 RefreshToken
 * @param {string} token - RefreshToken
 * @param {number} expire - 过期时间（秒），默认7天
 */
export function setRefreshToken(token, expire = 7 * 24 * 60 * 60) {
  storage.setCookie(REFRESH_TOKEN_KEY, token, expire)
}

/**
 * 清除所有 Token
 */
export function clearTokens() {
  storage.remove(ACCESS_TOKEN_KEY)
  storage.remove(TOKEN_EXPIRE_TIME)
  storage.removeCookie(REFRESH_TOKEN_KEY)
}

/**
 * 检查 AccessToken 是否即将过期（提前 5 分钟刷新）
 * @returns {boolean}
 */
export function isTokenExpiringSoon() {
  const expireTime = storage.get(TOKEN_EXPIRE_TIME)
  if (!expireTime) return false
  
  const now = Date.now()
  const expireTimestamp = typeof expireTime === 'string' 
    ? new Date(expireTime).getTime() 
    : expireTime
  const fiveMinutes = 5 * 60 * 1000 // 5分钟
  
  return (expireTimestamp - now) < fiveMinutes
}

/**
 * 检查 AccessToken 是否已过期
 * @returns {boolean}
 */
export function isTokenExpired() {
  const expireTime = storage.get(TOKEN_EXPIRE_TIME)
  if (!expireTime) return true
  
  const now = Date.now()
  const expireTimestamp = typeof expireTime === 'string' 
    ? new Date(expireTime).getTime() 
    : expireTime
  
  return expireTimestamp <= now
}

