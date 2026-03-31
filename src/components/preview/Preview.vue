<template>
  <div>
    <PreviewImage ref="previewImageRef" :image-list="[imageUrl]" v-if="fileInfo.fileCategory == FileCategory.IMAGE" />
    <Window v-else :show="windowShow" @close="closeWindow"
      :width="fileInfo.fileCategory == FileCategory.VIDEO ? 1200 : 900" :title="fileInfo.filename"
      :align="fileInfo.fileCategory == FileCategory.VIDEO ? 'center' : 'top'">
      <PreviewVideo :url="url" v-if="fileInfo.fileCategory == FileCategory.VIDEO" />
      <PreviewDoc :url="url" :type="fileInfo.fileType"
        v-if="fileInfo.fileType == 4 || fileInfo.fileType == 5 || fileInfo.fileType == 6" />
      <PreviewCode :url="url" :language="language" v-if="fileInfo.fileType == 8 || fileInfo.fileType == 7" />
      <PreviewAudio :url="url" v-if="fileInfo.fileCategory == FileCategory.MUSIC" />
      <PreviewOther :downloadUrl="downloadUrl" :createDownloadUrl="createDownloadUrl" :file-info="fileInfo"
        v-if="fileInfo.fileCategory == FileCategory.OTHER" />
    </Window>
  </div>
</template>

<script>
export default {
  name: 'Preview'
}
</script>
<script setup>
import { nextTick, ref, computed } from 'vue'
import PreviewImage from './components/Image.vue'
import { FileCategory } from '@/enums/fileCategoryEnum'
import Window from '@/components/Window.vue'
import PreviewVideo from './components/Video.vue'
import fileSetting from '@/settings/fileSetting'
import PreviewDoc from './components/Doc.vue'
import PreviewCode from './components/Code.vue'
import { ElMessage } from 'element-plus'
import PreviewOther from './components/Other.vue'
import PreviewAudio from './components/Audio.vue'
import { useGlobalSetting } from '@/hooks/setting'

const { fileUrlMap } = fileSetting
const url = ref(null)
const downloadUrl = ref(null)
const createDownloadUrl = ref(null)
const previewImageRef = ref()
const fileInfo = ref({})
const windowShow = ref(false)
const language = ref(null)
const globalSetting = useGlobalSetting()

const imageUrl = computed(() => {
  return url.value
})

function buildPreviewUrl(showPart, data) {
  let _url = fileUrlMap[showPart].fileUrl
  if (showPart == 0) {
    _url = _url + '/' + data.id
  } else {
    _url = _url + '/' + data.userId + '/' + data.id
  }
  return buildAbsoluteUrl(_url)
}

function buildDownloadUrl(showPart, data) {
  let _downloadUrl = fileUrlMap[showPart].downloadUrl
  if (showPart == 0) {
    _downloadUrl = _downloadUrl + '/' + data.id
  } else {
    _downloadUrl = _downloadUrl + '/' + data.id
  }
  return buildAbsoluteUrl(_downloadUrl)
}

function buildAbsoluteUrl(url) {
  if (!url) return url
  if (/^https?:\/\//i.test(url)) return url
  const apiUrl = (globalSetting.apiUrl || '').replace(/\/$/, '')
  return `${apiUrl}${url}`
}

function showPreview(data, showPart) {
  fileInfo.value = data
  language.value = data.filename.substring(data.filename.lastIndexOf('.') + 1)
  url.value = buildPreviewUrl(showPart, data)
  downloadUrl.value = buildDownloadUrl(showPart, data)
  if (/^doc$/.test(data.filename)) {
    ElMessage.info('抱歉，该类型文件暂不支持预览')
    return
  }
  if (FileCategory.IMAGE == data.fileCategory) {
    nextTick(() => {
      previewImageRef.value.show(0)
    })
  } else {
    windowShow.value = true
    createDownloadUrl.value = ''
  }
}

function closeWindow() {
  windowShow.value = false
}
defineExpose({ showPreview })
</script>
<style lang="scss" scoped></style>
