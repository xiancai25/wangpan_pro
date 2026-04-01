import { storage } from '@/utils/Storage'
import { defineStore } from 'pinia'
import { USER_SPACE } from '../mutation-types'
import { getUseSpaceApi } from '@/api/user'
import { store } from '@/store'

export const useUserStore = defineStore({
  id: 'app-user',
  state: () => ({
    userSpace: storage.get(USER_SPACE, { useSpace: 0, totalSpace: 1 })
  }),
  getters: {
    getUserSapce() {
      return this.userSpace
    }
  },
  actions: {
    setUserSapce(userSpace) {
      this.userSpace = userSpace
    },
    // 获取用户使用空间
    async fetchUserSpace() {
      try {
        const res = await getUseSpaceApi()
        const totalSpace = Number(res?.totalSpace ?? res?.spaceTotal ?? 0)
        const useSpace = Number(res?.useSpace ?? res?.spaceUsed ?? 0)
        const normalizedSpace = {
          totalSpace: Number.isFinite(totalSpace) ? totalSpace : 0,
          useSpace: Number.isFinite(useSpace) ? useSpace : 0
        }
        const ex = 7 * 24 * 60 * 60
        storage.set(USER_SPACE, normalizedSpace, ex)
        this.setUserSapce(normalizedSpace)
        return Promise.resolve(normalizedSpace)
      } catch (e) {
        return Promise.reject(e)
      }
    }
  }
})

// Need to be used outside the setup
export function useUserStoreWidthOut() {
  return useUserStore(store)
}
