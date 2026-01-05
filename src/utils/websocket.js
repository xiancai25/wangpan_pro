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
    this.heartbeatTimeoutTimer = null // 心跳响应超时定时器
    this.reconnectCount = 0
    this.maxReconnectCount = 5
    this.reconnectInterval = 3000 // 3秒
    this.heartbeatInterval = 30000 // 30秒
    this.heartbeatTimeout = 10000 // 心跳响应超时时间：10秒
    this.pongReceived = true // 是否收到 pong 响应
    this.listeners = new Map() // 存储事件监听器
    this.isManualClose = false // 是否手动关闭
  }

  /**
   * 连接 WebSocket
   * @param {string} url - WebSocket 地址
   */
  connect(url) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      console.log('WebSocket 已连接')
      return
    }

    try {
            if (!url) {
        const env = getAppEnvConfig()
        const apiUrl = env.VITE_GLOB_API_URL || 'http://localhost:8082'
        const wsProtocol = apiUrl.startsWith('https') ? 'wss' : 'ws'
        const wsHost = apiUrl.replace(/^https?:\/\//, '')
        url = `${wsProtocol}://${wsHost}/ws/upload`
      }

      this.ws = new WebSocket(url)

      this.ws.onopen = () => {
        console.log('WebSocket 连接成功')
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
          console.error('WebSocket 消息解析失败:', error)
          // 如果不是 JSON，直接传递原始数据
          this.emit('message', event.data)
        }
      }

      this.ws.onerror = (error) => {
        console.error('WebSocket 错误:', error)
        this.emit('error', error)
      }

      this.ws.onclose = () => {
        console.log('WebSocket 连接关闭')
        this.stopHeartbeat()
        this.emit('close')

        // 如果不是手动关闭，尝试重连
        if (!this.isManualClose && this.reconnectCount < this.maxReconnectCount) {
          this.reconnect()
        }
      }
    } catch (error) {
      console.error('WebSocket 连接失败:', error)
      this.emit('error', error)
    }
  }

  /**
   * 处理接收到的消息
   */
  handleMessage(data) {
    // 特殊处理 pong 消息（心跳响应）
    if (data.type === 'pong') {
      this.pongReceived = true
      // 清除心跳超时定时器
      if (this.heartbeatTimeoutTimer) {
        clearTimeout(this.heartbeatTimeoutTimer)
        this.heartbeatTimeoutTimer = null
      }
      // pong 消息不触发通用 message 事件，只用于心跳检测
      return
    }

    // 普通消息：根据消息类型分发
    if (data.type) {
      this.emit(data.type, data)
    }
    // 通用消息事件（不包括 pong）
    this.emit('message', data)
  }

  /**
   * 发送消息
   * @param {Object|string} data - 要发送的数据
   */
  send(data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const message = typeof data === 'string' ? data : JSON.stringify(data)
      this.ws.send(message)
    } else {
      console.warn('WebSocket 未连接，无法发送消息')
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
    this.pongReceived = true // 初始化时设为 true，避免首次心跳就触发重连
    
    this.heartbeatTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        // 发送心跳
        this.send({ type: 'ping' })
        
        // 重置 pong 接收标记
        this.pongReceived = false
        
        // 设置心跳响应超时检测
        // 如果超过指定时间未收到 pong，认为连接断开，触发重连
        this.heartbeatTimeoutTimer = setTimeout(() => {
          if (!this.pongReceived) {
            console.warn(`心跳响应超时（超过${this.heartbeatTimeout / 1000}秒未收到pong），连接可能已断开，准备重连...`)
            // 心跳超时，主动关闭连接触发重连
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
              this.ws.close()
            }
          }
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
    // 清除心跳超时定时器
    if (this.heartbeatTimeoutTimer) {
      clearTimeout(this.heartbeatTimeoutTimer)
      this.heartbeatTimeoutTimer = null
    }
    this.pongReceived = true // 重置标记
  }

  /**
   * 重连
   */
  reconnect() {
    if (this.reconnectTimer) {
      return
    }

    this.reconnectCount++
    console.log(`尝试重连 WebSocket (${this.reconnectCount}/${this.maxReconnectCount})...`)

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this.connect()
    }, this.reconnectInterval)
  }

  /**
   * 关闭连接
   */
  close() {
    this.isManualClose = true
    this.stopHeartbeat()
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    if (this.ws) {
      this.ws.close()
      this.ws = null
    }
    this.listeners.clear()
  }

  /**
   * 获取连接状态
   */
  getReadyState() {
    if (!this.ws) return WebSocket.CLOSED
    return this.ws.readyState
  }

  /**
   * 是否已连接
   */
  isConnected() {
    return this.ws && this.ws.readyState === WebSocket.OPEN
  }
}

// 导出单例
export const wsManager = new WebSocketManager()

// 导出类，方便需要多个实例的场景
export default WebSocketManager

