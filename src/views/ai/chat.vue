<template>
  <div class="ai-page">
    <div class="ai-header">
      <div class="left">
        <span class="title">AI问答</span>
        <span class="desc">基于已上传文件进行内容总结（Word / PDF / Markdown）</span>
      </div>
    </div>

    <div class="ai-body">
      <div class="file-panel">
        <div class="panel-title">可分析文件</div>
        <div class="file-list">
          <div v-for="item in files" :key="item.id" :class="['file-item', selectedFileId === item.id ? 'active' : '']"
            @click="selectedFileId = item.id">
            <div class="icon-wrap">
              <Icon :file-type="item.fileType" :width="24" />
            </div>
            <div class="meta">
              <div class="name">{{ item.filename }}</div>
              <div class="sub">{{ item.typeLabel }} · {{ item.sizeText }}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="chat-panel">
        <div class="chat-top">
          <div class="current-file">
            当前文件：<span class="file-name">{{ currentFile?.filename || '未选择' }}</span>
          </div>
          <div class="quick-actions">
            <el-button size="small" type="primary" plain :loading="sending"
              @click="askByPreset('请生成一段完整摘要。')">生成摘要</el-button>
            <el-button size="small" plain :loading="sending" @click="askByPreset('请提炼一份结构化大纲。')">提炼大纲</el-button>
            <el-button size="small" plain :loading="sending" @click="askByPreset('请输出关键结论与建议。')">关键结论</el-button>
          </div>
        </div>

        <div class="chat-window">
          <div v-if="messages.length === 0" class="empty-tip">请选择文件并开始提问</div>
          <div v-for="msg in messages" :key="msg.id"
            :class="['msg-row', msg.role === 'user' ? 'is-user' : 'is-assistant']">
            <div class="bubble">
              {{ msg.content }}
            </div>
          </div>
        </div>

        <div class="chat-input">
          <el-input v-model="inputValue" type="textarea" :rows="3" resize="none"
            placeholder="请输入你的问题，例如：请总结这份文档的核心观点与行动项。" @keydown.enter.exact.prevent="handleSend" />
          <div class="actions">
            <span class="hint">支持文件类型：.docx / .pdf / .md / .txt</span>
            <el-button type="primary" :loading="sending" :disabled="!canSend" @click="handleSend">发送</el-button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
export default {
  name: 'AiChat'
}
</script>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import Icon from '@/components/Icon.vue'
import { loadDataList } from '@/api/file'
import { summarizeFileApi } from '@/api/ai'
import { size2Str } from '@/utils'

const files = ref([])
const sending = ref(false)
const supportExt = ['.docx', '.pdf', '.md', '.txt']

const selectedFileId = ref('')
const inputValue = ref('请基于当前文件，给出三段式摘要：背景、核心问题、下一步建议。')

const currentFile = computed(() => files.value.find((item) => item.id === selectedFileId.value))
const canSend = computed(() => {
  return !!currentFile.value && !!(inputValue.value || '').trim() && !sending.value
})

const messages = ref([])

const getExt = (name = '') => {
  const i = name.lastIndexOf('.')
  return i >= 0 ? name.substring(i).toLowerCase() : ''
}

const getTypeLabel = (ext) => {
  if (ext === '.docx') return 'Word'
  if (ext === '.pdf') return 'PDF'
  if (ext === '.md') return 'Markdown'
  if (ext === '.txt') return 'Text'
  return 'Unknown'
}

const pushMessage = (role, content) => {
  messages.value.push({
    id: `${Date.now()}_${Math.random().toString(16).slice(2)}`,
    role,
    content
  })
}

const loadFiles = async () => {
  try {
    const res = await loadDataList({ page: 1, pageSize: 200, filePid: 'folder_0' })
    const rows = (res.records || []).filter((row) => {
      if (row.folderType === 1) return false
      return supportExt.includes(getExt(row.filename))
    })

    files.value = rows.map((row) => {
      const ext = getExt(row.filename)
      return {
        id: row.id,
        filename: row.filename,
        fileType: row.fileType,
        typeLabel: getTypeLabel(ext),
        sizeText: row.fileSize ? size2Str(row.fileSize) : '-'
      }
    })

    if (files.value.length > 0) {
      selectedFileId.value = files.value[0].id
      pushMessage('assistant', `已加载 ${files.value.length} 个可分析文件，请选择后提问。`)
    } else {
      pushMessage('assistant', '未找到可分析文件，请先上传 .docx / .pdf / .md / .txt 文件。')
    }
  } catch (error) {
    ElMessage.error(error?.message || '加载文件列表失败')
  }
}

const sendQuestion = async (presetPrompt) => {
  const file = currentFile.value
  if (!file) {
    ElMessage.warning('请先选择文件')
    return
  }

  const prompt = (presetPrompt || inputValue.value || '').trim()
  if (!prompt) {
    ElMessage.warning('请输入问题')
    return
  }

  pushMessage('user', prompt)
  if (!presetPrompt) {
    inputValue.value = ''
  }
  sending.value = true
  try {
    const res = await summarizeFileApi({
      fileId: file.id,
      prompt
    })
    const answer = res?.answer || res?.data?.answer || '模型未返回内容'
    pushMessage('assistant', answer)
  } catch (error) {
    const msg = error?.message || '请求失败，请检查后端与API Key配置'
    pushMessage('assistant', `请求失败：${msg}`)
    ElMessage.error(msg)
  } finally {
    sending.value = false
  }
}

const handleSend = () => {
  if (sending.value) return
  sendQuestion()
}

const askByPreset = async (prompt) => {
  await sendQuestion(prompt)
}

onMounted(() => {
  loadFiles()
})
</script>

<style lang="scss" scoped>
.ai-page {
  height: 100%;
  padding: 16px 20px 20px;
}

.ai-header {
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: space-between;

  .title {
    font-size: 18px;
    font-weight: 700;
    color: #0f172a;
    margin-right: 10px;
  }

  .desc {
    font-size: 13px;
    color: #64748b;
  }
}

.ai-body {
  height: calc(100% - 56px);
  display: flex;
  gap: 16px;
}

.file-panel {
  width: 300px;
  background: #fff;
  border: 1px solid #edf1f7;
  border-radius: 12px;
  display: flex;
  flex-direction: column;

  .panel-title {
    height: 48px;
    line-height: 48px;
    padding: 0 16px;
    font-size: 14px;
    font-weight: 700;
    color: #334155;
    border-bottom: 1px solid #edf1f7;
  }

  .file-list {
    padding: 12px;
    overflow: auto;

    .file-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 10px;
      border-radius: 10px;
      cursor: pointer;
      border: 1px solid transparent;

      &:hover {
        background: #f8fafc;
      }

      &.active {
        background: #eef9fe;
        border-color: #d8efff;
      }

      .meta {
        min-width: 0;

        .name {
          font-size: 13px;
          color: #0f172a;
          font-weight: 600;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .sub {
          margin-top: 3px;
          font-size: 12px;
          color: #64748b;
        }
      }
    }
  }
}

.chat-panel {
  flex: 1;
  background: #fff;
  border: 1px solid #edf1f7;
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  min-width: 0;

  .chat-top {
    height: 60px;
    border-bottom: 1px solid #edf1f7;
    padding: 0 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;

    .current-file {
      font-size: 13px;
      color: #64748b;

      .file-name {
        color: #0f172a;
        font-weight: 600;
      }
    }
  }

  .chat-window {
    flex: 1;
    overflow: auto;
    padding: 16px;
    background: linear-gradient(180deg, #f8fbff 0%, #ffffff 40%);

    .empty-tip {
      color: #94a3b8;
      font-size: 13px;
      text-align: center;
      margin-top: 24px;
    }

    .msg-row {
      display: flex;
      margin-bottom: 12px;

      .bubble {
        max-width: 72%;
        line-height: 1.6;
        font-size: 13px;
        padding: 10px 12px;
        border-radius: 10px;
        white-space: pre-wrap;
      }

      &.is-assistant {
        justify-content: flex-start;

        .bubble {
          background: #f1f5f9;
          color: #0f172a;
        }
      }

      &.is-user {
        justify-content: flex-end;

        .bubble {
          background: #06a7ff;
          color: #fff;
        }
      }
    }
  }

  .chat-input {
    border-top: 1px solid #edf1f7;
    padding: 12px;

    .actions {
      margin-top: 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;

      .hint {
        color: #94a3b8;
        font-size: 12px;
      }
    }
  }
}
</style>
