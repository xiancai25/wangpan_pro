/**
 * WebSocket 工具类
 * 用于文件上传的实时通信
 */
import { getAppEnvConfig } from './env'

class WebSocketManager {
  constructor() {
    this.ws = null
    this.reconnectTimer = null
    this.heartbeatTimer = null
    this.heartbeatTimeoutTimer = null
    this.reconnectCount = 0
    this.maxReconnectCount = 10
    this.baseReconnectInterval = 2000
    this.maxReconnectInterval = 30000
    this.heartbeatInterval = 30000
    this.heartbeatTimeout = 10000
    this.pongReceived = true
    this.listeners = new Map()
    this.isManualClose = false
    this.wsUrl = null
    this.connectionState = 'disconnected'
    this.lastConnectTime = 0
    this.latencyHistory = []
    this.uploadSession = null
    this.reconnectBackoffFactor = 1.5
    this.jitterFactor = 0.3
  }

  /**
   * 连接 WebSocket
   * @param {string} url - WebSocket 地址
   */
  connect(url) {
    try {
      this.wsUrl = url || this.getWsUrl()
      this.setConnectionState('connecting')
      this.lastConnectTime = Date.now()
      
      console.log(`[WebSocket] Connecting to ${this.wsUrl} (attempt ${this.reconnectCount + 1})`)
      
      this.ws = new WebSocket(this.wsUrl)
      
      this.ws.onopen = () => {
        console.log('[WebSocket] 连接成功')
        this.setConnectionState('connected')
        this.reconnectCount = 0
        this.isManualClose = false
        this.startHeartbeat()
        this.emit('open')
      }

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          this.handleMessage(data)
        } catch (error) {
          console.error('[WebSocket] 消息解析失败:', error)
        }
      }

      this.ws.onerror = (error) => {
        console.error('[WebSocket] 错误:', error)
        this.setConnectionState('error')
        this.emit('error', error)
      }

      this.ws.onclose = (event) => {
        console.log(`[WebSocket] 连接关闭, code: ${event.code}, reason: ${event.reason}`)
        this.setConnectionState('disconnected')
        this.stopHeartbeat()
        this.emit('close', event)
        
        if (!this.isManualClose && this.reconnectCount < this.maxReconnectCount) {
          this.reconnect()
        }
      }
    } catch (error) {
      console.error('[WebSocket] 连接失败:', error)
      this.setConnectionState('error')
      this.emit('error', error)
      
      if (!this.isManualClose && this.reconnectCount < this.maxReconnectCount) {
        this.reconnect()
      }
    }
  }

  /**
   * 获取 WebSocket URL
   */
  getWsUrl() {
    const { VITE_GLOB_API_URL } = getAppEnvConfig()
    // 将 http:// 或 https:// 转换为 ws:// 或 wss://
    return VITE_GLOB_API_URL.replace(/^http/, 'ws')
  }

  /**
   * 处理接收到的消息
   * @param {Object} data - 消息数据
   */
  handleMessage(data) {
    if (data.type === 'pong') {
      this.pongReceived = true
      
      if (data.timestamp) {
        const latency = Date.now() - data.timestamp
        this.updateLatency(latency)
        if (latency > 1000) {
          console.warn(`[WebSocket] 高延迟: ${latency}ms`)
        }
      }
      
      if (this.heartbeatTimeoutTimer) {
        clearTimeout(this.heartbeatTimeoutTimer)
        this.heartbeatTimeoutTimer = null
      }
      return
    }

    if (data.type === 'connection_ready') {
      console.log('[WebSocket] 服务端连接就绪')
      this.emit('connection_ready', data.data)
      return
    }

    if (data.type === 'connection_terminated') {
      console.warn(`[WebSocket] 连接被服务端终止: ${data.data.reason}`)
      this.emit('connection_terminated', data.data)
      return
    }

    if (data.type === 'upload_session_ready') {
      console.log('[WebSocket] 上传会话已建立')
      this.emit('upload_session_ready', data.data)
      return
    }

    if (data.type === 'upload_progress_ack') {
      this.emit('upload_progress_ack', data.data)
      return
    }

    if (data.type === 'upload_complete_ack') {
      console.log('[WebSocket] 文件上传完成确认')
      this.uploadSession = null
      this.emit('upload_complete_ack', data.data)
      return
    }

    if (data.type === 'error') {
      console.error('[WebSocket] 服务端错误:', data.data.message)
      this.emit('server_error', data.data)
      return
    }

    if (data.type) {
      this.emit(data.type, data)
    }
    this.emit('message', data)
  }

  /**
   * 发送消息
   * @param {Object|string} data - 要发送的数据
   */
  send(data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        const message = typeof data === 'string' ? data : JSON.stringify(data)
        this.ws.send(message)
      } catch (error) {
        console.error('WebSocket 发送消息失败:', error)
        this.emit('error', error)
      }
    } else {
      console.error('WebSocket 未连接，无法发送消息')
      // 尝试重连后再发送
      if (!this.isManualClose && this.reconnectCount < this.maxReconnectCount) {
        this.reconnect()
      }
    }
  }

  /**
   * 订阅事件
   * @param {string} event - 事件名称
   * @param {Function} callback - 回调函数
   */
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, [])
    }
    this.listeners.get(event).push(callback)
  }

  /**
   * 取消订阅事件
   * @param {string} event - 事件名称
   * @param {Function} callback - 回调函数（可选，不传则移除所有）
   */
  off(event, callback) {
    if (!this.listeners.has(event)) return

    if (callback) {
      const callbacks = this.listeners.get(event)
      const index = callbacks.indexOf(callback)
      if (index > -1) {
        callbacks.splice(index, 1)
      }
    } else {
      this.listeners.delete(event)
    }
  }

  /**
   * 触发事件
   * @param {string} event - 事件名称
   * @param {*} data - 事件数据
   */
  emit(event, data) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).forEach((callback) => {
        try {
          callback(data)
        } catch (error) {
          console.error(`WebSocket 事件回调执行失败 [${event}]:`, error)
        }
      })
    }
  }

  /**
   * 开始心跳
   */
  startHeartbeat() {
    this.stopHeartbeat()
    this.pongReceived = true
    
    this.heartbeatTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        if (!this.pongReceived) {
          console.warn('[WebSocket] 心跳超时，关闭连接')
          this.ws.close()
          return
        }
        
        this.pongReceived = false
        this.send({ type: 'ping', timestamp: Date.now() })
        
        this.heartbeatTimeoutTimer = setTimeout(() => {
          console.warn('[WebSocket] 心跳响应超时')
          this.ws.close()
        }, this.heartbeatTimeout)
      }
    }, this.heartbeatInterval)
  }

  /**
   * 停止心跳
   */
  stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer)
      this.heartbeatTimer = null
    }
    if (this.heartbeatTimeoutTimer) {
      clearTimeout(this.heartbeatTimeoutTimer)
      this.heartbeatTimeoutTimer = null
    }
    this.pongReceived = true
  }

  /**
   * 计算重连间隔（指数退避 + 随机抖动）
   */
  calculateReconnectInterval() {
    const exponentialDelay = Math.min(
      this.baseReconnectInterval * Math.pow(this.reconnectBackoffFactor, this.reconnectCount),
      this.maxReconnectInterval
    )
    
    const jitter = exponentialDelay * this.jitterFactor
    const randomJitter = (Math.random() - 0.5) * 2 * jitter
    
    const finalDelay = Math.max(exponentialDelay + randomJitter, this.baseReconnectInterval)
    
    console.log(`[WebSocket] 重连延迟计算: ${Math.round(finalDelay)}ms (指数: ${Math.round(exponentialDelay)}ms, 抖动: ${Math.round(randomJitter)}ms)`)
    
    return Math.round(finalDelay)
  }

  /**
   * 重连
   */
  reconnect() {
    if (this.reconnectTimer) {
      return
    }

    this.reconnectCount++
    const reconnectDelay = this.calculateReconnectInterval()
    
    console.log(`[WebSocket] 尝试重连 (${this.reconnectCount}/${this.maxReconnectCount}), ${reconnectDelay}ms 后重试...`)
    this.emit('reconnecting', { count: this.reconnectCount, delay: reconnectDelay })

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this.connect()
    }, reconnectDelay)
  }

  /**
   * 关闭连接
   */
  close() {
    this.isManualClose = true
    this.setConnectionState('disconnected')
    this.stopHeartbeat()
    
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    
    if (this.ws) {
      this.ws.close()
      this.ws = null
    }
    
    console.log('[WebSocket] 连接已关闭')
    this.emit('close')
  }

  /**
   * 设置连接状态
   */
  setConnectionState(state) {
    const oldState = this.connectionState
    this.connectionState = state
    
    if (oldState !== state) {
      console.log(`[WebSocket] 状态变更: ${oldState} -> ${state}`)
      this.emit('state_change', { oldState, newState: state })
    }
  }

  /**
   * 更新延迟历史
   */
  updateLatency(latency) {
    this.latencyHistory.push(latency)
    if (this.latencyHistory.length > 10) {
      this.latencyHistory.shift()
    }
  }

  /**
   * 获取平均延迟
   */
  getAverageLatency() {
    if (this.latencyHistory.length === 0) return 0
    const sum = this.latencyHistory.reduce((a, b) => a + b, 0)
    return Math.round(sum / this.latencyHistory.length)
  }

  /**
   * 获取连接状态
   */
  getReadyState() {
    return this.ws ? this.ws.readyState : WebSocket.CLOSED
  }

  /**
   * 是否已连接
   */
  isConnected() {
    return this.ws && this.ws.readyState === WebSocket.OPEN
  }

  /**
   * 获取连接信息
   */
  getConnectionInfo() {
    return {
      state: this.connectionState,
      readyState: this.getReadyState(),
      isConnected: this.isConnected(),
      reconnectCount: this.reconnectCount,
      maxReconnectCount: this.maxReconnectCount,
      averageLatency: this.getAverageLatency(),
      lastConnectTime: this.lastConnectTime,
      hasUploadSession: !!this.uploadSession
    }
  }

  /**
   * 开始上传会话
   */
  startUploadSession(fileInfo) {
    this.uploadSession = {
      fileId: fileInfo.fileId,
      filename: fileInfo.filename,
      totalSize: fileInfo.totalSize,
      totalChunks: fileInfo.totalChunks,
      startTime: Date.now(),
      uploadedChunks: 0
    }
    
    this.send({
      type: 'upload_start',
      ...fileInfo
    })
  }

  /**
   * 发送上传进度
   */
  sendUploadProgress(progress) {
    if (this.uploadSession) {
      this.uploadSession.uploadedChunks = progress.uploadedChunks || 0
      
      this.send({
        type: 'upload_progress',
        fileId: this.uploadSession.fileId,
        filename: this.uploadSession.filename,
        uploadedChunks: this.uploadSession.uploadedChunks,
        totalChunks: this.uploadSession.totalChunks
      })
    }
  }

  /**
   * 完成上传会话
   */
  completeUploadSession() {
    if (this.uploadSession) {
      this.send({
        type: 'upload_complete',
        fileId: this.uploadSession.fileId
      })
    }
  }

  /**
   * 上传错误
   */
  reportUploadError(error) {
    if (this.uploadSession) {
      this.send({
        type: 'upload_error',
        fileId: this.uploadSession.fileId,
        error: error.message || error
      })
    }
  }
}

// 导出单例
export const wsManager = new WebSocketManager()

// 导出类，方便需要多个实例的场景
export default WebSocketManager

