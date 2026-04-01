import { http } from '@/utils/axios'

const prefix = '/ai'

/**
 * @description: 基于文件内容调用大模型总结
 */
export function summarizeFileApi(data) {
  return http.request({
    url: `${prefix}/summarize`,
    method: 'POST',
    data,
    timeout: 120 * 1000
  })
}
