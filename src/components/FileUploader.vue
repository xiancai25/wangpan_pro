<!-- <template>
  <div class="uploader-panel">
    <div class="uploader-header">
      <span>上传完成（{{ successNum }}/{{ fileList.length }}）</span>
    </div>
    <div class="uploader-body">
      <ul class="file-list">
        <li v-for="(item, index) in fileList" class="file-item">
          <div class="file-info">
            <div class="file-icon">
              <img
                src="https://staticwx.cdn.bcebos.com/mini-program/images/ic_image_v2.png"
                alt=""
              />
            </div>
            <div class="file-progress">
              <div
                :class="[
                  'name-text',
                  !showProgress(item.status) || item.cancel ? 'no-progress' : ''
                ]"
              >
                {{ item.filename }}
              </div>
              <el-progress
                :percentage="item.progress"
                :stroke-width="3"
                striped
                :show-text="false"
                striped-flow
                :duration="20"
                v-show="showProgress(item.status) && !item.cancel"
              ></el-progress>
              <div
                :class="['status', !showProgress(item.status) || item.cancel ? 'no-progress' : '']"
              >
                <span class="file-status" v-show="item == STATUS.init.value">
                  <span class="error">
                    <span class="cursor-p">{{ STATUS.init.desc }}</span>
                  </span>
                </span>
                <div class="file-size">{{ size2Str(item.totalSize) }}</div>
                <span class="speed"></span>
              </div>
            </div>
          </div>
          <div class="file-operate">
            <span
              title="所在文件夹"
              class="common-icon-container"
              v-show="
                item.status == STATUS.upload_finish.value ||
                item.status == STATUS.upload_seconds.value
              "
            >
              <Icon iconName="open_folder" custom-class="img" :width="28" />
            </span>
            <span
              title="暂停"
              class="common-icon-container"
              v-show="item.status == STATUS.uploading.value && !item.pause && !item.cancel"
              @click="pauseUpload(item.uid)"
            >
              <Icon iconName="pause" custom-class="img" :width="28" />
            </span>
            <span
              title="继续上传"
              class="common-icon-container"
              v-show="item.status == STATUS.uploading.value && item.pause"
              @click="continueUpload(item.uid)"
            >
              <Icon iconName="reupload" custom-class="img" :width="28" />
            </span>
            <span
              title="重试"
              class="common-icon-container"
              v-show="item.cancel"
              @click="retryUpload(item.uid)"
            >
              <Icon iconName="retry" custom-class="img" :width="28" />
            </span>
            <span
              title="取消"
              class="common-icon-container"
              v-show="
                (item.status == STATUS.uploading.value || item.status == STATUS.init.value) &&
                !item.cancel
              "
              @click="cancelUpload(item.uid)"
            >
              <Icon iconName="cancel" custom-class="img" :width="28" />
            </span>
          </div>
        </li>
      </ul>
      <span class="always-tips">- 仅展示本次上传任务 -</span>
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
import { computed, ref } from 'vue'
import { STATUS } from '@/enums/statusEnum'
import Icon from '@/components/Icon.vue'
import { size2Str } from '@/utils'
import SparkMD5 from 'spark-md5'
import { uploadFile } from '@/api/file'
import { ElMessage } from 'element-plus'

const emit = defineEmits(['uploadCallback'])

const chunkSize = 1024 * 1024 * 5
const fileList = ref([])
const delList = ref([])
const successNum = computed(() => {
  return fileList.value.filter((item) => {
    return item.status == STATUS.upload_finish.value || item.status == STATUS.upload_seconds.value
  }).length
})
function showProgress(status) {
  return status == STATUS.uploading.value || status == STATUS.init.value
}

const addFile = async (file, filePid) => {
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
    filePid: filePid,
    errorMsg: null
  }
  fileList.value.unshift(fileItem)
  if (fileItem.totalSize == 0) {
    fileItem.status = STATUS.empty.value
    return
  }
  let md5FileUid = await computeMD5(fileItem)
  if (md5FileUid == null) {
    return
  }
  fileUpload(md5FileUid)
}

defineExpose({ addFile })

async function computeMD5(fileItem) {
  let file = fileItem.file
  let blobSlice = File.prototype.slice || File.prototype.mozSlice || File.prototype.webkitSlice
  let chunks = Math.ceil(file.size / chunkSize)
  let currentChunk = 0
  let spark = new SparkMD5.ArrayBuffer()
  let fileReader = new FileReader()

  let loadNext = () => {
    let start = currentChunk * chunkSize
    let end = start + chunkSize >= file.size ? file.size : chunkSize
    fileReader.readAsArrayBuffer(blobSlice.call(file, start, end))
  }
  loadNext()

  return new Promise((resolve, reject) => {
    let resultFile = getFileByUid(file.uid)
    resultFile.status = STATUS.init.value
    fileReader.onload = (e) => {
      spark.append(e.target.result)
      currentChunk++
      if (currentChunk < chunks) {
        // console.log(`第${file.name}, ${currentChunk}分片解析完成，开始第${currentChunk+1}`)
        let percent = Math.floor((currentChunk / chunks) * 100)
        resultFile.progress = percent
        loadNext()
      } else {
        let md5 = spark.end()
        spark.destroy()
        resultFile.progress = 100
        resultFile.md5 = md5
        // setTimeout(() => {
        resultFile.progress = 0
        resultFile.status = STATUS.uploading.value
        // }, 500)
        resolve(fileItem.uid)
      }
    }
    fileReader.onerror = () => {
      resultFile.progress = -1
      resultFile.status = STATUS.fail.value
      resolve(fileItem.uid)
    }
  }).catch((error) => {
    console.log(error)
    return null
  })
}
// 获取文件
const getFileByUid = (uid) => {
  let file = fileList.value.find((item) => {
    return item.file.uid == uid
  })
  return file
}

const fileUpload = async (uid, chunkIndex) => {
  chunkIndex = chunkIndex ? chunkIndex : 0
  // 分片上传
  let currentFile = getFileByUid(uid)
  const file = currentFile.file
  const fileSize = currentFile.totalSize
  const chunks = Math.ceil(fileSize / chunkSize)
  for (let i = chunkIndex; i < chunks; i++) {
    let delIndex = delList.value.indexOf(uid)
    if (delIndex != -1) {
      delList.value.splice(delIndex, 1)
      break
    }
    currentFile = getFileByUid(uid)
    if (currentFile.pause) {
      break
    }
    if (currentFile.cancel) {
      break
    }
    let start = i * chunkSize
    let end = start + chunkSize >= fileSize ? fileSize : start + chunkSize
    let chunkFile = file.slice(start, end)
    try {
      let result = await uploadFile(
        {
          file: chunkFile,
          filename: file.name,
          fileMd5: currentFile.md5,
          chunkIndex: i,
          chunks: chunks,
          id: currentFile.id,
          filePid: currentFile.filePid
        },
        {
          onUploadProgress: (progress) => {
            let loaded = progress.loaded
            if (loaded > fileSize) {
              loaded = fileSize
            }
            currentFile.uploadSize = i * chunkSize + loaded
            currentFile.progress = Math.floor((currentFile.uploadSize / fileSize) * 100)
          }
        }
      )
      currentFile.id = result.id
      currentFile.status = STATUS[result.status].value
      currentFile.chunkIndex = i
      if (
        result.status == STATUS.upload_seconds.value ||
        result.status == STATUS.upload_finish.value
      ) {
        ElMessage.success('文件上传成功～')
        currentFile.progress = 100
        emit('uploadCallback')
        break
      }
    } catch (error) {
      console.log(error)
      currentFile.status = STATUS.fail.value
    }
  }
}

// 暂停上传
function pauseUpload(uid) {
  getFileByUid(uid).pause = true
}
// 继续上传
function continueUpload(uid) {
  const currentFile = getFileByUid(uid)
  currentFile.pause = false
  fileUpload(currentFile.uid, currentFile.chunkIndex + 1)
}

// 取消上传
function cancelUpload(uid) {
  getFileByUid(uid).cancel = true
}

// 重试
function retryUpload(uid) {
  const currentFile = getFileByUid(uid)
  currentFile.cancel = false
  fileUpload(currentFile.uid)
}
</script>
<style lang="scss" scoped>
.uploader-panel {
  height: 408px;
  width: 560px;
  font-size: 12px;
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
    .always-tips {
      text-align: center;
      width: 100%;
      display: inline-block;
      color: #afb3bf;
      margin-bottom: -12px;
    }
  }
}
</style> -->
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
import { uploadFile, checkUploadedChunks } from '@/api/file' // 新增：查询已上传分片接口
import { ElMessage } from 'element-plus'
import { wsManager } from '@/utils/websocket' // WebSocket 管理器
import { useWindowSizeFn } from '@/utils/useWindowSizeFn'

const emit = defineEmits(['uploadCallback'])

// 分片大小：5MB
const chunkSize = 1024 * 1024 * 5
const fileList = ref([])
const delList = ref([])

// 响应式窗口尺寸
const windowWidth = ref(window.innerWidth)
const windowHeight = ref(window.innerHeight)

// 监听窗口大小变化
useWindowSizeFn(() => {
  windowWidth.value = window.innerWidth
  windowHeight.value = window.innerHeight
  calculateVisibleCount()
}, 150)

// 每个文件项的高度（根据响应式断点动态计算）
const getItemHeight = computed(() => {
  if (windowWidth.value <= 480) return 60
  if (windowWidth.value <= 640) return 64
  if (windowWidth.value <= 768) return 68
  return 72
})

// 容器可用高度（根据响应式断点动态计算）
const getAvailableHeight = computed(() => {
  // 头部高度
  let headerHeight = 40
  if (windowWidth.value <= 480) headerHeight = 34
  else if (windowWidth.value <= 640) headerHeight = 36
  else if (windowWidth.value <= 768) headerHeight = 38
  
  // 底部提示高度
  const tipsHeight = 20
  
  // 计算可用高度
  let panelHeight = 408
  if (windowWidth.value <= 480) panelHeight = Math.min(350, windowHeight.value * 0.6)
  else if (windowWidth.value <= 640) panelHeight = Math.min(400, windowHeight.value * 0.65)
  else if (windowWidth.value <= 768) panelHeight = Math.min(450, windowHeight.value * 0.7)
  else if (windowWidth.value <= 1024) panelHeight = Math.min(500, windowHeight.value * 0.75)
  
  return panelHeight - headerHeight - tipsHeight
})

// 可显示的文件数量
const visibleCount = ref(10)

// 计算可显示的数量
const calculateVisibleCount = () => {
  const itemHeight = getItemHeight.value
  const availableHeight = getAvailableHeight.value
  const count = Math.floor(availableHeight / itemHeight)
  // 至少显示3个，最多显示20个
  visibleCount.value = Math.max(3, Math.min(count, 20))
}

// 初始计算
calculateVisibleCount()

// 显示的文件列表（根据可见数量过滤）
const visibleFileList = computed(() => {
  return fileList.value.slice(0, visibleCount.value)
})

// 是否有更多文件未显示
const hasMoreFiles = computed(() => {
  return fileList.value.length > visibleCount.value
})

// 成功上传数量
const successNum = computed(() => {
  return fileList.value.filter((item) => {
    return item.status === STATUS.upload_finish.value || item.status === STATUS.upload_seconds.value
  }).length
})

// 是否显示进度条
function showProgress(status) {
  return status === STATUS.uploading.value || status === STATUS.init.value
}

// 新增文件到上传列表
//添加文件时检测是否已有该文件，如果有则提示已在上传列表中
const addFile = async (file, filePid) => {
  // 避免重复添加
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
    chunkIndex: 0, // 当前上传到的分片索引
    uploadedChunks: [], // 已上传的分片索引（断点续传用）
    filePid: filePid,
    errorMsg: null,
    speed: '' // 上传速度
  }

  fileList.value.unshift(fileItem)

  // 空文件处理
  if (fileItem.totalSize === 0) {
    fileItem.status = STATUS.empty.value
    fileItem.errorMsg = '文件大小为0，无法上传'
    return
  }

  // 计算MD5（核心：断点续传的文件标识）
  try {
    await computeMD5(fileItem)
    // MD5计算完成后，先查询已上传分片，再开始上传
    await checkUploadedChunksApi(fileItem)
    // 开始上传
    fileUpload(fileItem.uid)
  } catch (error) {
    fileItem.status = STATUS.fail.value
    fileItem.errorMsg = 'MD5计算失败：' + error.message
    console.error('MD5计算失败', error)
  }
}

// 暴露addFile方法给父组件
defineExpose({ addFile })


// WebSocket 消息处理
const handleWebSocketMessage = (data) => {
  // 处理上传进度更新
  if (data.type === 'upload_progress' && data.fileMd5) {
    const fileItem = fileList.value.find(item => item.md5 === data.fileMd5)
    if (fileItem) {
      // 更新进度
      if (data.progress !== undefined) {
        fileItem.progress = data.progress
      }
      if (data.uploadSize !== undefined) {
        fileItem.uploadSize = data.uploadSize
      }
      if (data.chunkIndex !== undefined) {
        fileItem.chunkIndex = data.chunkIndex
      }
      if (data.uploadedChunks) {
        fileItem.uploadedChunks = data.uploadedChunks
      }
      if (data.speed) {
        fileItem.speed = data.speed
      }
    }
  }

  // 处理上传状态更新
  if (data.type === 'upload_status' && data.fileMd5) {
    const fileItem = fileList.value.find(item => item.md5 === data.fileMd5)
    if (fileItem) {
      if (data.status) {
        fileItem.status = STATUS[data.status]?.value || fileItem.status
      }
      if (data.errorMsg) {
        fileItem.errorMsg = data.errorMsg
      }
      if (data.id) {
        fileItem.id = data.id
      }
      // 上传完成
      if (data.status === 'upload_finish' || data.status === 'upload_seconds') {
        fileItem.progress = 100
        fileItem.speed = ''
        ElMessage.success(`${fileItem.filename} 上传成功～`)
        emit('uploadCallback', fileItem)
      }
    }
  }

  // 处理上传错误
  if (data.type === 'upload_error' && data.fileMd5) {
    const fileItem = fileList.value.find(item => item.md5 === data.fileMd5)
    if (fileItem) {
      fileItem.status = STATUS.fail.value
      fileItem.errorMsg = data.message || '上传失败'
      ElMessage.error(`${fileItem.filename} 上传失败：${fileItem.errorMsg}`)
    }
  }
}

// 初始化 WebSocket
const initWebSocket = () => {
  // 连接 WebSocket
  wsManager.connect()

  // 监听消息
  wsManager.on('message', handleWebSocketMessage)
  wsManager.on('upload_progress', handleWebSocketMessage)
  wsManager.on('upload_status', handleWebSocketMessage)
  wsManager.on('upload_error', handleWebSocketMessage)

  // 监听连接状态
  wsManager.on('open', () => {
    console.log('WebSocket 已连接，可以接收实时上传进度')
  })

  wsManager.on('close', () => {
    console.log('WebSocket 连接已关闭')
  })

  wsManager.on('error', (error) => {
    console.error('WebSocket 连接错误:', error)
    // WebSocket 连接失败不影响 HTTP 上传功能
  })
}

// 组件挂载时初始化 WebSocket
onMounted(() => {
  initWebSocket()
  // 初始化时计算一次
  calculateVisibleCount()
  // 监听窗口大小变化，重新计算
  window.addEventListener('resize', calculateVisibleCount)
})

// 组件卸载时关闭 WebSocket
onUnmounted(() => {
  wsManager.off('message', handleWebSocketMessage)
  wsManager.off('upload_progress', handleWebSocketMessage)
  wsManager.off('upload_status', handleWebSocketMessage)
  wsManager.off('upload_error', handleWebSocketMessage)
  // 移除窗口大小监听
  window.removeEventListener('resize', calculateVisibleCount)
  // 注意：这里不关闭 WebSocket 连接，因为可能其他组件也在使用
  // 如果确定只有这个组件使用，可以调用 wsManager.close()
})

// 计算文件MD5
async function computeMD5(fileItem) {
  return new Promise((resolve, reject) => {
    const file = fileItem.file
    const blobSlice = File.prototype.slice || File.prototype.mozSlice || File.prototype.webkitSlice
    const chunks = Math.ceil(file.size / chunkSize)
    let currentChunk = 0
    const spark = new SparkMD5.ArrayBuffer()
    const fileReader = new FileReader()

    // 读取下一个分片
    const loadNextChunk = () => {
      const start = currentChunk * chunkSize
      const end = Math.min(start + chunkSize, file.size)
      fileReader.readAsArrayBuffer(blobSlice.call(file, start, end))
    }

    // 文件读取成功
    fileReader.onload = (e) => {
      try {
        spark.append(e.target.result)
        currentChunk++

        // 更新MD5计算进度
        const percent = Math.floor((currentChunk / chunks) * 100)
        fileItem.progress = percent
        fileItem.status = STATUS.init.value

        if (currentChunk < chunks) {
          loadNextChunk() // 继续读取下一分片
        } else {
          // MD5计算完成
          const md5 = spark.end()
          spark.destroy() // 释放内存

          fileItem.md5 = md5
          fileItem.progress = 0 // 重置进度，准备上传
          fileItem.status = STATUS.uploading.value
          resolve(md5)
        }
      } catch (error) {
        reject(error)
      }
    }

    // 文件读取失败
    fileReader.onerror = (error) => {
      reject(new Error('文件读取失败：' + error.message))
    }

    // 开始读取第一个分片
    loadNextChunk()
  })
}

// 查询已上传分片（断点续传核心）
async function checkUploadedChunksApi(fileItem) {
  try {
    const result = await checkUploadedChunks({
      fileMd5: fileItem.md5,
      filename: fileItem.filename,
      filePid: fileItem.filePid
    })
    // 保存已上传分片索引
    fileItem.uploadedChunks = result.uploadedChunks || []
    // 计算已上传进度
    const uploadedSize = fileItem.uploadedChunks.length * chunkSize
    fileItem.uploadSize = uploadedSize
    fileItem.progress = Math.floor((uploadedSize / fileItem.totalSize) * 100)
    // 更新当前分片索引为已上传的最后一个+1
    fileItem.chunkIndex = fileItem.uploadedChunks.length
  } catch (error) {
    // 查询失败，默认未上传任何分片
    fileItem.uploadedChunks = []
    fileItem.chunkIndex = 0
    console.warn('查询已上传分片失败，将重新上传所有分片：', error.message)
  }
}

// 根据UID获取文件项
const getFileByUid = (uid) => {
  return fileList.value.find(item => item.uid === uid)
}

// 分片上传核心逻辑
const fileUpload = async (uid) => {
  const fileItem = getFileByUid(uid)
  if (!fileItem) return
  if (fileItem.pause || fileItem.cancel) return // 暂停/取消状态，停止上传

  const file = fileItem.file
  const fileSize = fileItem.totalSize
  const chunks = Math.ceil(fileSize / chunkSize)
  let startTime = Date.now()

  // 通过 WebSocket 通知服务器开始上传（如果 WebSocket 已连接）
  if (wsManager.isConnected()) {
    wsManager.send({
      type: 'upload_start',
      fileMd5: fileItem.md5,
      filename: fileItem.filename,
      fileSize: fileSize,
      chunks: chunks,
      filePid: fileItem.filePid
    })
  }

  // 从当前分片索引开始上传
  for (let i = fileItem.chunkIndex; i < chunks; i++) {
    // 检查暂停/取消状态
    if (fileItem.pause || fileItem.cancel) {
      fileItem.chunkIndex = i // 保存当前分片索引
      // 通知服务器暂停
      if (wsManager.isConnected()) {
        wsManager.send({
          type: 'upload_pause',
          fileMd5: fileItem.md5,
          chunkIndex: i
        })
      }
      return
    }

    // 跳过已上传的分片（断点续传）
    if (fileItem.uploadedChunks.includes(i)) {
      fileItem.chunkIndex = i + 1
      continue
    }

    try {
      // 切割分片
      const start = i * chunkSize
      const end = Math.min(start + chunkSize, fileSize)
      const chunkFile = file.slice(start, end)

      // 构造表单数据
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

      // 通过 WebSocket 通知开始上传分片
      if (wsManager.isConnected()) {
        wsManager.send({
          type: 'chunk_start',
          fileMd5: fileItem.md5,
          chunkIndex: i,
          chunkSize: chunkFile.size
        })
      }

      // 上传分片（保留原有 HTTP 上传功能）
      const result = await uploadFile(formData, {
        onUploadProgress: (progressEvent) => {
          // 计算实时进度
          const loaded = progressEvent.loaded
          const totalUploaded = fileItem.uploadedChunks.length * chunkSize + loaded
          fileItem.uploadSize = Math.min(totalUploaded, fileSize)
          fileItem.progress = Math.floor((fileItem.uploadSize / fileSize) * 100)

          // 计算上传速度
          const duration = (Date.now() - startTime) / 1000
          if (duration > 0) {
            const speed = (loaded / duration) / 1024 / 1024 // MB/s
            fileItem.speed = `${speed.toFixed(2)} MB/s`
          }

          // 通过 WebSocket 发送进度更新（可选，用于服务器端实时监控）
          if (wsManager.isConnected()) {
            wsManager.send({
              type: 'chunk_progress',
              fileMd5: fileItem.md5,
              chunkIndex: i,
              loaded: loaded,
              total: progressEvent.total || chunkFile.size,
              progress: fileItem.progress,
              uploadSize: fileItem.uploadSize,
              speed: fileItem.speed
            })
          }
        }
      })

      // 上传成功处理
      startTime = Date.now() // 重置开始时间
      fileItem.id = result.id
      fileItem.status = STATUS[result.status].value
      fileItem.chunkIndex = i + 1 // 更新当前分片索引
      fileItem.uploadedChunks.push(i) // 标记该分片已上传

      // 通过 WebSocket 通知分片上传完成
      if (wsManager.isConnected()) {
        wsManager.send({
          type: 'chunk_complete',
          fileMd5: fileItem.md5,
          chunkIndex: i,
          status: result.status
        })
      }

      // 上传完成
      if (result.status === STATUS.upload_finish.value || result.status === STATUS.upload_seconds.value) {
        fileItem.progress = 100
        fileItem.speed = ''
        ElMessage.success(`${fileItem.filename} 上传成功～`)
        
        // 通过 WebSocket 通知上传完成
        if (wsManager.isConnected()) {
          wsManager.send({
            type: 'upload_complete',
            fileMd5: fileItem.md5,
            filename: fileItem.filename,
            status: result.status,
            id: result.id
          })
        }
        
        emit('uploadCallback', fileItem)
        break
      }
    } catch (error) {
      // 上传失败处理
      fileItem.status = STATUS.fail.value
      fileItem.errorMsg = error.message || '分片上传失败'
      ElMessage.error(`${fileItem.filename} 上传失败：${fileItem.errorMsg}`)
      
      // 通过 WebSocket 通知上传失败
      if (wsManager.isConnected()) {
        wsManager.send({
          type: 'upload_error',
          fileMd5: fileItem.md5,
          chunkIndex: i,
          message: fileItem.errorMsg
        })
      }
      
      break
    }
  }
}

// 暂停上传
function pauseUpload(uid) {
  const fileItem = getFileByUid(uid)
  if (fileItem) {
    fileItem.pause = true
    fileItem.speed = ''
    ElMessage.info(`${fileItem.filename} 已暂停上传`)
  }
}

// 继续上传
function continueUpload(uid) {
  const fileItem = getFileByUid(uid)
  if (fileItem) {
    fileItem.pause = false
    fileItem.status = STATUS.uploading.value
    ElMessage.info(`${fileItem.filename} 继续上传`)
    
    // 通过 WebSocket 通知继续上传
    if (wsManager.isConnected()) {
      wsManager.send({
        type: 'upload_resume',
        fileMd5: fileItem.md5,
        chunkIndex: fileItem.chunkIndex
      })
    }
    
    fileUpload(uid) // 从当前分片继续上传
  }
}

// 取消上传
function cancelUpload(uid) {
  const fileItem = getFileByUid(uid)
  if (fileItem) {
    fileItem.cancel = true
    fileItem.pause = true
    fileItem.speed = ''
    fileItem.status = STATUS.init.value
    ElMessage.info(`${fileItem.filename} 已取消上传`)
    
    // 通过 WebSocket 通知取消上传
    if (wsManager.isConnected()) {
      wsManager.send({
        type: 'upload_cancel',
        fileMd5: fileItem.md5,
        chunkIndex: fileItem.chunkIndex
      })
    }
  }
}

// 重试上传
function retryUpload(uid) {
  const fileItem = getFileByUid(uid)
  if (fileItem) {
    // 重置状态
    fileItem.cancel = false
    fileItem.pause = false
    fileItem.errorMsg = null
    fileItem.status = STATUS.uploading.value
    
    // 通过 WebSocket 通知重试上传
    if (wsManager.isConnected()) {
      wsManager.send({
        type: 'upload_retry',
        fileMd5: fileItem.md5,
        filename: fileItem.filename
      })
    }
    
    // 重新查询已上传分片（避免服务端状态变更）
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
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 8px 0;

      .always-tips {
        text-align: center;
        width: 100%;
        display: inline-block;
        color: #afb3bf;
        font-size: 12px;
      }

      .more-files-tips {
        text-align: center;
        color: #06a7ff;
        font-size: 11px;
        font-weight: 500;
      }
    }
  }
}

// 平板设备（768px - 1024px）
@media screen and (max-width: 1024px) {
  .uploader-panel {
    width: 90%;
    max-width: 560px;
    height: auto;
    min-height: 350px;
    max-height: 500px;

    .uploader-body {
      height: calc(100% - 40px);
      min-height: 310px;
    }
  }
}

// 中等屏幕（640px - 768px）
@media screen and (max-width: 768px) {
  .uploader-panel {
    width: 95%;
    height: auto;
    min-height: 300px;
    max-height: 450px;
    font-size: 11px;

    .uploader-header {
      font-size: 13px;
      padding: 8px 12px;
      height: 38px;
    }

    .uploader-body {
      height: calc(100% - 38px);
      min-height: 262px;

      .file-list .file-item {
        height: 68px;
        line-height: 68px;

        .file-info {
          width: calc(100% - 100px);
          height: 68px;

          .file-icon {
            width: 36px;
            height: 36px;
            top: 16px;
            left: 8px;
          }

          .file-progress {
            left: 50px;
            width: calc(100% - 50px);

            .name-text {
              font-size: 13px;
              padding: 8px 0;
            }

            .status {
              padding-top: 8px;

              .file-size {
                font-size: 11px;
              }

              .speed {
                font-size: 11px;
                right: 4px;
              }
            }
          }
        }

        .file-operate {
          width: 100px;
          padding-left: 4px;

          .common-icon-container {
            width: 26px;
            height: 26px;
            margin-left: 8px;
          }
        }
      }
    }
  }
}

// 小屏幕/手机（480px - 640px）
@media screen and (max-width: 640px) {
  .uploader-panel {
    width: 100%;
    height: auto;
    min-height: 280px;
    max-height: 400px;
    font-size: 10px;

    .uploader-header {
      font-size: 12px;
      padding: 6px 10px;
      height: 36px;
      line-height: 22px;
    }

    .uploader-body {
      height: calc(100% - 36px);
      min-height: 244px;

      .file-list .file-item {
        height: 64px;
        line-height: 64px;

        .file-info {
          width: calc(100% - 90px);
          height: 64px;

          .file-icon {
            width: 32px;
            height: 32px;
            top: 16px;
            left: 6px;
          }

          .file-progress {
            left: 44px;
            width: calc(100% - 44px);

            .name-text {
              font-size: 12px;
              padding: 6px 0;
            }

            .name-text.no-progress {
              padding: 16px 0 0 0;
            }

            .status {
              padding-top: 6px;

              .file-status {
                font-size: 11px;
              }

              .file-size {
                font-size: 10px;
              }

              .speed {
                font-size: 10px;
                right: 2px;
              }
            }

            .status.no-progress {
              padding-top: 4px;
            }
          }
        }

        .file-operate {
          width: 90px;
          padding-left: 2px;

          .common-icon-container {
            width: 24px;
            height: 24px;
            margin-left: 6px;
          }
        }
      }

      .always-tips {
        font-size: 10px;
        margin-bottom: -10px;
      }
    }
  }
}

// 超小屏幕（小于 480px）
@media screen and (max-width: 480px) {
  .uploader-panel {
    width: 100%;
    height: auto;
    min-height: 250px;
    max-height: 350px;
    font-size: 9px;

    .uploader-header {
      font-size: 11px;
      padding: 5px 8px;
      height: 34px;
      line-height: 20px;
    }

    .uploader-body {
      height: calc(100% - 34px);
      min-height: 216px;

      .file-list .file-item {
        height: 60px;
        line-height: 60px;

        .file-info {
          width: calc(100% - 80px);
          height: 60px;

          .file-icon {
            width: 28px;
            height: 28px;
            top: 16px;
            left: 4px;
          }

          .file-progress {
            left: 38px;
            width: calc(100% - 38px);

            .name-text {
              font-size: 11px;
              padding: 5px 0;
            }

            .name-text.no-progress {
              padding: 14px 0 0 0;
            }

            .status {
              padding-top: 5px;

              .file-status {
                font-size: 10px;
              }

              .file-size {
                font-size: 9px;
              }

              .speed {
                font-size: 9px;
                right: 0;
              }
            }

            .status.no-progress {
              padding-top: 3px;
            }
          }
        }

        .file-operate {
          width: 80px;
          padding-left: 0;

          .common-icon-container {
            width: 22px;
            height: 22px;
            margin-left: 4px;
          }
        }
      }

      .always-tips {
        font-size: 9px;
        margin-bottom: -8px;
      }
    }
  }
}

// 横屏模式优化
@media screen and (max-width: 768px) and (orientation: landscape) {
  .uploader-panel {
    max-height: 300px;

    .uploader-body {
      max-height: 260px;
    }
  }
}
</style>