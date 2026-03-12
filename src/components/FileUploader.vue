<template>
  <div class="uploader-panel">
    <div class="uploader-header">
      <span>上传完成（{{ successNum }}/{{ fileList.length }}）</span>
    </div>
    <div class="uploader-body">
      <ul class="file-list">
        <li v-for="(item, index) in visibleFileList" :key="item.uid" class="file-item">
          <div class="file-info">
            <div class="file-icon">
              <img src="https://staticwx.cdn.bcebos.com/mini-program/images/ic_image_v2.png" alt="" />
            </div>
            <div class="file-progress">
              <div :class="[
                'name-text',
                !showProgress(item.status) || item.cancel ? 'no-progress' : ''
              ]">
                {{ item.filename }}
              </div>
              <el-progress :percentage="item.progress" :stroke-width="3" striped :show-text="false" striped-flow
                :duration="20" v-show="showProgress(item.status) && !item.cancel"></el-progress>
              <div :class="['status', !showProgress(item.status) || item.cancel ? 'no-progress' : '']">
                <span class="file-status" v-show="item.status === STATUS.init.value">
                  <span class="error">
                    <span class="cursor-p">{{ STATUS.init.desc }}</span>
                  </span>
                </span>
                <span class="file-status" v-show="item.status === STATUS.fail.value">
                  <span class="error">
                    <span class="cursor-p">{{ item.errorMsg || '上传失败' }}</span>
                  </span>
                </span>
                <div class="file-size">{{ size2Str(item.totalSize) }}</div>
                <span class="speed">{{ item.speed || '' }}</span>
              </div>
            </div>
          </div>
          <div class="file-operate">
            <span title="所在文件夹" class="common-icon-container" v-show="item.status === STATUS.upload_finish.value ||
              item.status === STATUS.upload_seconds.value
              ">
              <Icon iconName="open_folder" custom-class="img" :width="28" />
            </span>
            <span title="暂停" class="common-icon-container"
              v-show="item.status === STATUS.uploading.value && !item.pause && !item.cancel"
              @click="pauseUpload(item.uid)">
              <Icon iconName="pause" custom-class="img" :width="28" />
            </span>
            <span title="继续上传" class="common-icon-container"
              v-show="item.status === STATUS.uploading.value && item.pause" @click="continueUpload(item.uid)">
              <Icon iconName="reupload" custom-class="img" :width="28" />
            </span>
            <span title="重试" class="common-icon-container" v-show="item.cancel || item.status === STATUS.fail.value"
              @click="retryUpload(item.uid)">
              <Icon iconName="retry" custom-class="img" :width="28" />
            </span>
            <span title="取消" class="common-icon-container" v-show="(item.status === STATUS.uploading.value || item.status === STATUS.init.value) &&
              !item.cancel
              " @click="cancelUpload(item.uid)">
              <Icon iconName="cancel" custom-class="img" :width="28" />
            </span>
          </div>
        </li>
      </ul>
      <div class="footer-info">
        <span class="always-tips">- 仅展示本次上传任务 -</span>
        <span v-if="hasMoreFiles" class="more-files-tips">
          还有 {{ fileList.length - visibleCount }} 个文件未显示
        </span>
      </div>
    </div>
  </div>
</template>

<script>
export default {
  name: 'FileUploader',
  components: { Icon }
}
</script>
<script setup>
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { STATUS } from '@/enums/statusEnum'
import Icon from '@/components/Icon.vue'
import { size2Str } from '@/utils'
import SparkMD5 from 'spark-md5'
import { uploadFile, checkUploadedChunks } from '@/api/file'
import { ElMessage } from 'element-plus'
import { useWindowSizeFn } from '@/utils/useWindowSizeFn'
import { wsManager } from '@/utils/websocket'

const emit = defineEmits(['uploadCallback'])

const chunkSize = 1024 * 1024 * 5
const fileList = ref([])
const delList = ref([])

const windowWidth = ref(window.innerWidth)
const windowHeight = ref(window.innerHeight)

useWindowSizeFn(() => {
  windowWidth.value = window.innerWidth
  windowHeight.value = window.innerHeight
  calculateVisibleCount()
}, 150)

const getItemHeight = computed(() => {
  if (windowWidth.value <= 480) return 60
  if (windowWidth.value <= 640) return 64
  if (windowWidth.value <= 768) return 68
  return 72
})

const getAvailableHeight = computed(() => {
  let headerHeight = 40
  if (windowWidth.value <= 480) headerHeight = 34
  else if (windowWidth.value <= 640) headerHeight = 36
  else if (windowWidth.value <= 768) headerHeight = 38

  const tipsHeight = 20

  let panelHeight = 408
  if (windowWidth.value <= 480) panelHeight = Math.min(350, windowHeight.value * 0.6)
  else if (windowWidth.value <= 640) panelHeight = Math.min(400, windowHeight.value * 0.65)
  else if (windowWidth.value <= 768) panelHeight = Math.min(450, windowHeight.value * 0.7)
  else if (windowWidth.value <= 1024) panelHeight = Math.min(500, windowHeight.value * 0.75)

  return panelHeight - headerHeight - tipsHeight
})

const visibleCount = ref(10)

const calculateVisibleCount = () => {
  const itemHeight = getItemHeight.value
  const availableHeight = getAvailableHeight.value
  const count = Math.floor(availableHeight / itemHeight)
  visibleCount.value = Math.max(3, Math.min(count, 20))
}

calculateVisibleCount()

const visibleFileList = computed(() => {
  return fileList.value.slice(0, visibleCount.value)
})

const hasMoreFiles = computed(() => {
  return fileList.value.length > visibleCount.value
})

const successNum = computed(() => {
  return fileList.value.filter((item) => {
    return item.status === STATUS.upload_finish.value || item.status === STATUS.upload_seconds.value
  }).length
})

function showProgress(status) {
  return status === STATUS.uploading.value || status === STATUS.init.value
}

const addFile = async (file, filePid) => {
  if (fileList.value.some(item => item.uid === file.uid)) {
    ElMessage.warning('该文件已在上传列表中')
    return
  }

  const fileItem = {
    file: file,
    uid: file.uid,
    md5: null,
    filename: file.name,
    status: STATUS.init.value,
    uploadSize: 0,
    totalSize: file.size,
    progress: 0,
    pause: false,
    cancel: false,
    chunkIndex: 0,
    uploadedChunks: [],
    filePid: filePid,
    errorMsg: null,
    speed: '',
    fileId: null
  }

  fileList.value.unshift(fileItem)

  if (fileItem.totalSize === 0) {
    fileItem.status = STATUS.empty.value
    fileItem.errorMsg = '文件大小为0，无法上传'
    return
  }

  try {
    await computeMD5(fileItem)
    await checkUploadedChunksApi(fileItem)
    fileUpload(fileItem.uid)
  } catch (error) {
    fileItem.status = STATUS.fail.value
    fileItem.errorMsg = 'MD5计算失败：' + error.message
    console.error('MD5计算失败', error)
  }
}

defineExpose({ addFile })

onMounted(() => {
  calculateVisibleCount()
  window.addEventListener('resize', calculateVisibleCount)

  if (!wsManager.isConnected()) {
    wsManager.connect()
  }

  wsManager.on('connection_ready', (data) => {
    console.log('[FileUploader] WebSocket 连接就绪:', data)
  })

  wsManager.on('connection_terminated', (data) => {
    console.warn('[FileUploader] WebSocket 连接被终止:', data)
  })

  wsManager.on('upload_session_ready', (data) => {
    console.log('[FileUploader] 上传会话已建立:', data)
  })

  wsManager.on('upload_progress_ack', (data) => {
    console.log('[FileUploader] 上传进度确认:', data)
  })

  wsManager.on('upload_complete_ack', (data) => {
    console.log('[FileUploader] 上传完成确认:', data)
  })

  wsManager.on('reconnecting', (data) => {
    console.log(`[FileUploader] WebSocket 重连中 (${data.count}/${wsManager.maxReconnectCount})`)
  })

  wsManager.on('state_change', (data) => {
    console.log(`[FileUploader] WebSocket 状态变更: ${data.oldState} -> ${data.newState}`)
  })
})

onUnmounted(() => {
  window.removeEventListener('resize', calculateVisibleCount)
  wsManager.off('connection_ready')
  wsManager.off('connection_terminated')
  wsManager.off('upload_session_ready')
  wsManager.off('upload_progress_ack')
  wsManager.off('upload_complete_ack')
  wsManager.off('reconnecting')
  wsManager.off('state_change')
})

async function computeMD5(fileItem) {
  return new Promise((resolve, reject) => {
    const file = fileItem.file
    const blobSlice = File.prototype.slice || File.prototype.mozSlice || File.prototype.webkitSlice
    const chunks = Math.ceil(file.size / chunkSize)
    let currentChunk = 0
    const spark = new SparkMD5.ArrayBuffer()
    const fileReader = new FileReader()

    const loadNextChunk = () => {
      const start = currentChunk * chunkSize
      const end = Math.min(start + chunkSize, file.size)
      fileReader.readAsArrayBuffer(blobSlice.call(file, start, end))
    }

    fileReader.onload = (e) => {
      try {
        spark.append(e.target.result)
        currentChunk++
        const percent = Math.floor((currentChunk / chunks) * 100)
        fileItem.progress = percent
        fileItem.status = STATUS.init.value

        if (currentChunk < chunks) {
          loadNextChunk()
        } else {
          const md5 = spark.end()
          spark.destroy()
          fileItem.md5 = md5
          fileItem.progress = 0
          fileItem.status = STATUS.uploading.value
          resolve(md5)
        }
      } catch (error) {
        reject(error)
      }
    }

    fileReader.onerror = (error) => {
      reject(new Error('文件读取失败：' + error.message))
    }

    loadNextChunk()
  })
}

async function checkUploadedChunksApi(fileItem) {
  try {
    const result = await checkUploadedChunks({
      fileMd5: fileItem.md5,
      filename: fileItem.filename,
      filePid: fileItem.filePid
    })
    // 修复：从result.data中获取uploadedChunks
    fileItem.uploadedChunks = result.uploadedChunks || (result.data ? result.data.uploadedChunks : [])
    const uploadedSize = fileItem.uploadedChunks.length * chunkSize
    fileItem.uploadSize = uploadedSize
    fileItem.progress = Math.floor((uploadedSize / fileItem.totalSize) * 100)
    fileItem.chunkIndex = fileItem.uploadedChunks.length
  } catch (error) {
    fileItem.uploadedChunks = []
    fileItem.chunkIndex = 0
    console.warn('查询已上传分片失败，将重新上传所有分片：', error.message)
  }
}

const getFileByUid = (uid) => {
  return fileList.value.find(item => item.uid === uid)
}

const fileUpload = async (uid) => {
  const fileItem = getFileByUid(uid)
  if (!fileItem) return
  if (fileItem.pause || fileItem.cancel) return

  const file = fileItem.file
  const fileSize = fileItem.totalSize
  const chunks = Math.ceil(fileSize / chunkSize)
  let startTime = Date.now()

  const fileInfo = {
    fileId: fileItem.uid,
    filename: fileItem.filename,
    totalSize: fileItem.totalSize,
    totalChunks: chunks
  }

  if (wsManager.isConnected()) {
    wsManager.startUploadSession(fileInfo)
  }

  for (let i = fileItem.chunkIndex; i < chunks; i++) {
    if (fileItem.pause || fileItem.cancel) {
      fileItem.chunkIndex = i
      if (wsManager.isConnected()) {
        wsManager.reportUploadError(new Error('上传已暂停'))
      }
      return
    }

    if (fileItem.uploadedChunks.includes(i)) {
      fileItem.chunkIndex = i + 1
      continue
    }

    try {
      const start = i * chunkSize
      const end = Math.min(start + chunkSize, fileSize)
      const chunkFile = file.slice(start, end)

      const formData = new FormData()
      formData.append('file', chunkFile)
      formData.append('filename', fileItem.filename)
      formData.append('fileMd5', fileItem.md5)
      formData.append('chunkIndex', i)
      formData.append('chunks', chunks)
      formData.append('filePid', fileItem.filePid)
      if (fileItem.id) {
        formData.append('id', fileItem.id)
      }

      const result = await uploadFile(formData, {
        onUploadProgress: (progressEvent) => {
          const loaded = progressEvent.loaded
          const totalUploaded = fileItem.uploadedChunks.length * chunkSize + loaded
          fileItem.uploadSize = Math.min(totalUploaded, fileSize)
          fileItem.progress = Math.floor((fileItem.uploadSize / fileSize) * 100)

          const duration = (Date.now() - startTime) / 1000
          if (duration > 0) {
            const speed = (loaded / duration) / 1024 / 1024
            fileItem.speed = `${speed.toFixed(2)} MB/s`
          }

          if (wsManager.isConnected()) {
            wsManager.sendUploadProgress({
              uploadedChunks: fileItem.uploadedChunks.length + 1,
              totalChunks: chunks
            })
          }
        }
      })

      startTime = Date.now()

      // 修复：从 result.data 中获取数据
      const responseData = result.data || result
      fileItem.id = responseData.id
      fileItem.status = STATUS[responseData.status]?.value || STATUS.upload_finish.value
      fileItem.chunkIndex = i + 1
      fileItem.uploadedChunks.push(i)
      fileItem.fileId = responseData.id

      if (wsManager.isConnected()) {
        wsManager.sendUploadProgress({
          uploadedChunks: fileItem.uploadedChunks.length,
          totalChunks: chunks
        })
      }

      if (responseData.status === STATUS.upload_finish.value || responseData.status === STATUS.upload_seconds.value) {
        fileItem.progress = 100
        fileItem.speed = ''

        if (wsManager.isConnected()) {
          wsManager.completeUploadSession()
        }

        ElMessage.success(`${fileItem.filename} 上传成功～`)
        emit('uploadCallback', fileItem)
        break
      }
    } catch (error) {
      fileItem.status = STATUS.fail.value
      // 修复：正确处理后端返回的错误格式
      let errorMessage = '分片上传失败'
      if (error && typeof error === 'object') {
        if (error.message) {
          errorMessage = error.message
        } else if (error.msg) {
          errorMessage = error.msg
        } else if (typeof error === 'string') {
          errorMessage = error
        }
      } else if (typeof error === 'string') {
        errorMessage = error
      }
      fileItem.errorMsg = errorMessage

      if (wsManager.isConnected()) {
        wsManager.reportUploadError(error)
      }

      ElMessage.error(`${fileItem.filename} 上传失败：${fileItem.errorMsg}`)
      break
    }
  }
}

function pauseUpload(uid) {
  const fileItem = getFileByUid(uid)
  if (fileItem) {
    fileItem.pause = true
    fileItem.speed = ''
    ElMessage.info(`${fileItem.filename} 已暂停上传`)
  }
}

function continueUpload(uid) {
  const fileItem = getFileByUid(uid)
  if (fileItem) {
    fileItem.pause = false
    fileItem.status = STATUS.uploading.value
    ElMessage.info(`${fileItem.filename} 继续上传`)
    fileUpload(uid)
  }
}

function cancelUpload(uid) {
  const fileItem = getFileByUid(uid)
  if (fileItem) {
    fileItem.cancel = true
    fileItem.pause = true
    fileItem.speed = ''
    fileItem.status = STATUS.init.value
    ElMessage.info(`${fileItem.filename} 已取消上传`)
  }
}

function retryUpload(uid) {
  const fileItem = getFileByUid(uid)
  if (fileItem) {
    fileItem.cancel = false
    fileItem.pause = false
    fileItem.errorMsg = null
    fileItem.status = STATUS.uploading.value
    checkUploadedChunksApi(fileItem).then(() => {
      ElMessage.info(`${fileItem.filename} 开始重试上传`)
      fileUpload(uid)
    })
  }
}
</script>

<style lang="scss" scoped>
.uploader-panel {
  height: 408px;
  width: 560px;
  font-size: 12px;
  max-width: 100%;
  box-sizing: border-box;

  .uploader-header {
    font-size: 14px;
    font-weight: 600;
    border-bottom-width: 1px;
    border-color: #f4f4f4;
    border-bottom-style: solid;
    height: 40px;
    line-height: 24px;
    padding: 8px 16px;
  }

  .uploader-body {
    position: relative;
    overflow: hidden;
    overflow-y: auto;
    height: 349px;

    .file-list .file-item {
      position: relative;
      border-bottom: 1px solid #f2f6fd;
      height: 72px;
      line-height: 72px;

      .file-info {
        position: relative;
        overflow: hidden;
        width: 416px;
        height: 72px;
        white-space: nowrap;
        text-overflow: ellipsis;
        display: inline-block;

        .file-icon {
          position: absolute;
          top: 15px;
          left: 10px;
          width: 40px;
          height: 40px;

          img {
            width: 100%;
            height: 100%;
            position: absolute;
            right: 0;
            border: 0;
            vertical-align: middle;
          }
        }

        .file-progress {
          display: inline-block;
          position: absolute;
          left: 56px;
          line-height: 1;
          width: 360px;

          .name-text {
            display: block;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            font-size: 14px;
            color: #03081a;
            padding: 10px 0;
          }

          .name-text.no-progress {
            padding: 19px 0 0 0;
          }

          .status {
            padding-top: 10px;
            position: relative;

            .file-status {
              overflow: hidden;
              text-overflow: ellipsis;
              color: #ff436a;
              vertical-align: bottom;

              .error {
                display: inline-block;
                padding-right: 8px;
              }
            }

            .file-size {
              font-size: 12px;
              color: #878c9c;
              display: inline-block;
            }

            .speed {
              position: absolute;
              right: 8px;
              color: #06a7ff;
            }
          }

          .status.no-progress {
            padding-top: 6px;
          }
        }
      }

      .file-operate {
        display: inline-block;
        padding: 0;
        padding-left: 8px;
        width: calc(100% - 416px);
        display: inline-block;
        height: 72px;

        .common-icon-container {
          background: #f0faff;
          border-radius: 13.28px;
          display: inline-block;
          width: 28px;
          height: 28px;
          position: relative;
          color: #06a7ff;
          margin-left: 12px;
          cursor: pointer;

          .img {
            position: absolute;
            top: 0;
            left: 0;
          }
        }
      }
    }

    .footer-info {
      text-align: center;
      width: 100%;
      display: inline-block;
      color: #afb3bf;
      margin-bottom: -12px;

      .always-tips {
        display: block;
        margin-top: 10px;
      }

      .more-files-tips {
        display: block;
        margin-top: 5px;
        color: #06a7ff;
      }
    }
  }
}
</style>
