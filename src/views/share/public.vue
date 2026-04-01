<template>
  <div class="public-share-page">
    <div class="card">
      <h2>文件分享</h2>
      <div v-if="loading" class="state">正在加载分享信息...</div>
      <div v-else-if="error" class="state error">{{ error }}</div>
      <template v-else>
        <div class="file-row">
          <Icon :file-type="shareInfo.fileType" :cover="shareInfo.fileCover" :width="42" />
          <div class="meta">
            <div class="name">{{ shareInfo.filename }}</div>
            <div class="sub">大小：{{ shareInfo.fileSize ? size2Str(shareInfo.fileSize) : '-' }}</div>
          </div>
        </div>

        <el-form label-width="80px" class="form">
          <el-form-item label="提取码">
            <el-input v-model.trim="code" maxlength="8" placeholder="无提取码可留空" />
          </el-form-item>
        </el-form>

        <div class="actions">
          <el-button type="primary" @click="reloadShare">验证访问</el-button>
          <el-button type="success" @click="downloadFile">下载文件</el-button>
        </div>
      </template>
    </div>
  </div>
</template>

<script>
export default {
  name: 'PublicSharePage'
}
</script>
<script setup>
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import Icon from '@/components/Icon.vue'
import { size2Str } from '@/utils'
import { getPublicShareApi } from '@/api/share'
import { useGlobalSetting } from '@/hooks/setting'

const route = useRoute()
const globalSetting = useGlobalSetting()
const loading = ref(false)
const error = ref('')
const shareInfo = ref({})
const code = ref(route.query.code || '')

const loadShare = async () => {
  loading.value = true
  error.value = ''
  try {
    const res = await getPublicShareApi(route.params.shareId, code.value)
    shareInfo.value = res
  } catch (e) {
    error.value = e?.message || '分享链接不可用'
  } finally {
    loading.value = false
  }
}

const reloadShare = async () => {
  await loadShare()
  if (!error.value) {
    ElMessage.success('验证成功')
  }
}

const downloadFile = () => {
  const baseApiUrl = (globalSetting.apiUrl || window.location.origin).replace(/\/$/, '')
  const shareId = route.params.shareId
  const query = code.value ? `?code=${encodeURIComponent(code.value)}` : ''
  const url = `${baseApiUrl}/share/public/${shareId}/download${query}`
  window.open(url, '_blank')
}

onMounted(() => {
  loadShare()
})
</script>

<style scoped>
.public-share-page {
  min-height: 100vh;
  background: linear-gradient(135deg, #eef5ff 0%, #f8fbff 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.card {
  width: 100%;
  max-width: 560px;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 10px 30px rgba(20, 64, 144, 0.12);
  padding: 24px;
}

.file-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 8px;
}

.meta .name {
  font-weight: 600;
  color: #1f2b3d;
}

.meta .sub {
  color: #6b7a90;
  margin-top: 3px;
  font-size: 13px;
}

.form {
  margin-top: 18px;
}

.actions {
  display: flex;
  gap: 10px;
}

.state {
  margin-top: 14px;
  color: #51627a;
}

.state.error {
  color: #d03050;
}
</style>
