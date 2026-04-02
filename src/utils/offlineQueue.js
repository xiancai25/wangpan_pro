const DB_NAME = 'baidupan_offline_db'
const DB_VERSION = 1
const STORE_NAME = 'submit_queue'

const RETRYABLE_HTTP_STATUS = new Set([408, 425, 429, 500, 502, 503, 504])

function openDb() {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
    request.onupgradeneeded = (event) => {
      const db = event.target.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: 'id',
          autoIncrement: true
        })
        store.createIndex('by_fingerprint', 'fingerprint', { unique: false })
        store.createIndex('by_lastAccessAt', 'lastAccessAt', { unique: false })
        store.createIndex('by_nextRetryAt', 'nextRetryAt', { unique: false })
      }
    }
  })
}

function runStore(db, mode, handler) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode)
    const store = tx.objectStore(STORE_NAME)
    let result
    tx.onerror = () => reject(tx.error)
    tx.oncomplete = () => resolve(result)
    result = handler(store, tx)
  })
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function parseMaybeJson(data) {
  if (typeof data !== 'string') {
    return data
  }
  try {
    return JSON.parse(data)
  } catch (e) {
    return data
  }
}

function safeStringify(value) {
  try {
    return JSON.stringify(value)
  } catch (e) {
    return ''
  }
}

function isRetriableHttpError(error) {
  const status = error?.response?.status
  return RETRYABLE_HTTP_STATUS.has(status)
}

function isNetworkOrTimeoutError(error) {
  const msg = String(error?.message || '')
  const code = error?.code
  return !error?.response || msg.includes('Network Error') || (code === 'ECONNABORTED' && msg.includes('timeout'))
}

function normalizeMethod(method = 'GET') {
  return String(method).toUpperCase()
}

function stripUnsafeHeaders(headers = {}) {
  const normalized = { ...headers }
  delete normalized.Authorization
  return normalized
}

function buildFingerprint(config) {
  const method = normalizeMethod(config.method)
  const payload = {
    url: config.url || '',
    params: config.params || {},
    data: parseMaybeJson(config.data)
  }
  return `${method}:${payload.url}:${safeStringify(payload)}`
}

function isUnsupportedBody(data) {
  if (!data) {
    return false
  }
  if (typeof FormData !== 'undefined' && data instanceof FormData) {
    return true
  }
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    return true
  }
  if (typeof ArrayBuffer !== 'undefined' && data instanceof ArrayBuffer) {
    return true
  }
  return false
}

class IndexedDbRequestQueue {
  constructor({ maxEntries = 300 }) {
    this.maxEntries = maxEntries
  }

  async enqueue(config) {
    const method = normalizeMethod(config?.method)
    if (['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      return false
    }

    if (isUnsupportedBody(config?.data)) {
      return false
    }

    const now = Date.now()
    const payload = {
      method,
      url: config.url,
      baseURL: config.baseURL,
      params: config.params || {},
      data: parseMaybeJson(config.data),
      timeout: config.timeout,
      withCredentials: config.withCredentials,
      headers: stripUnsafeHeaders(config.headers || {}),
      requestOptions: {
        ...(config.requestOptions || {}),
        enableOfflineQueue: false
      }
    }

    const fingerprint = buildFingerprint(payload)
    const db = await openDb()

    try {
      await runStore(db, 'readwrite', async (store) => {
        const index = store.index('by_fingerprint')
        const existed = await requestToPromise(index.get(fingerprint))
        if (existed) {
          existed.payload = payload
          existed.lastAccessAt = now
          existed.nextRetryAt = now
          existed.updatedAt = now
          await requestToPromise(store.put(existed))
          return
        }
        await requestToPromise(
          store.add({
            fingerprint,
            payload,
            retryCount: 0,
            createdAt: now,
            updatedAt: now,
            lastAccessAt: now,
            nextRetryAt: now
          })
        )
      })
      await this.evictLruIfNeeded(db)
      return true
    } finally {
      db.close()
    }
  }

  async getDueItems(limit = 10) {
    const now = Date.now()
    const db = await openDb()
    try {
      return await runStore(db, 'readonly', (store) => {
        return new Promise((resolve, reject) => {
          const due = []
          const request = store.openCursor()
          request.onerror = () => reject(request.error)
          request.onsuccess = (event) => {
            const cursor = event.target.result
            if (!cursor) {
              due.sort((a, b) => a.createdAt - b.createdAt)
              resolve(due.slice(0, limit))
              return
            }
            const item = cursor.value
            if ((item.nextRetryAt || 0) <= now) {
              due.push(item)
            }
            cursor.continue()
          }
        })
      })
    } finally {
      db.close()
    }
  }

  async remove(id) {
    const db = await openDb()
    try {
      await runStore(db, 'readwrite', async (store) => {
        await requestToPromise(store.delete(id))
      })
    } finally {
      db.close()
    }
  }

  async markRetry(id, retryCount) {
    const db = await openDb()
    try {
      await runStore(db, 'readwrite', async (store) => {
        const item = await requestToPromise(store.get(id))
        if (!item) {
          return
        }
        const now = Date.now()
        const exp = Math.min(6, retryCount)
        const delay = Math.min(60 * 1000, 2000 * Math.pow(2, exp))
        item.retryCount = retryCount
        item.updatedAt = now
        item.lastAccessAt = now
        item.nextRetryAt = now + delay
        await requestToPromise(store.put(item))
      })
    } finally {
      db.close()
    }
  }

  async evictLruIfNeeded(dbArg) {
    const db = dbArg || (await openDb())
    try {
      const allItems = await runStore(db, 'readonly', (store) => {
        return requestToPromise(store.getAll())
      })
      if (allItems.length <= this.maxEntries) {
        return
      }
      const needDelete = allItems.length - this.maxEntries
      const victims = allItems
        .sort((a, b) => (a.lastAccessAt || 0) - (b.lastAccessAt || 0))
        .slice(0, needDelete)
      await runStore(db, 'readwrite', async (store) => {
        for (const item of victims) {
          await requestToPromise(store.delete(item.id))
        }
      })
    } finally {
      if (!dbArg) {
        db.close()
      }
    }
  }
}

export class OfflineSubmitManager {
  constructor({ sender, maxEntries = 300 }) {
    this.queue = new IndexedDbRequestQueue({ maxEntries })
    this.sender = sender
    this.flushing = false
    this.started = false
    this.timer = null
  }

  start() {
    if (this.started || typeof window === 'undefined') {
      return
    }
    this.started = true
    window.addEventListener('online', () => {
      this.flush()
    })
    this.timer = window.setInterval(() => {
      if (navigator.onLine) {
        this.flush()
      }
    }, 15000)

    if (navigator.onLine) {
      this.flush()
    }
  }

  async enqueue(config) {
    return this.queue.enqueue(config)
  }

  async flush() {
    if (this.flushing || !navigator.onLine) {
      return
    }
    this.flushing = true
    try {
      const items = await this.queue.getDueItems(20)
      for (const item of items) {
        try {
          await this.sender({
            ...item.payload,
            __fromOfflineReplay: true,
            requestOptions: {
              ...(item.payload.requestOptions || {}),
              enableOfflineQueue: false
            }
          })
          await this.queue.remove(item.id)
        } catch (error) {
          if (isNetworkOrTimeoutError(error) || isRetriableHttpError(error)) {
            await this.queue.markRetry(item.id, (item.retryCount || 0) + 1)
            if (!navigator.onLine) {
              break
            }
          } else {
            await this.queue.remove(item.id)
          }
        }
      }
    } finally {
      this.flushing = false
    }
  }
}

export function createOfflineSubmitManager(options) {
  return new OfflineSubmitManager(options)
}

export function shouldQueueOffline(config, error) {
  const method = normalizeMethod(config?.method)
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return false
  }
  if (config?.__fromOfflineReplay) {
    return false
  }
  if (config?.requestOptions?.enableOfflineQueue === false) {
    return false
  }

  const url = String(config?.url || '')
  if (url.includes('/login') || url.includes('/refreshToken') || url.includes('/logout')) {
    return false
  }

  if (isUnsupportedBody(config?.data)) {
    return false
  }

  return isNetworkOrTimeoutError(error)
}
