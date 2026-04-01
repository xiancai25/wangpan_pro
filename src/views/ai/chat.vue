<template>
  <div class="ai-page">
    <div class="ai-header">
      <div class="left">
        <span class="title">AI问答</span>
        <span class="desc">基于已上传文件进行内容总结（Word / PDF / Markdown）</span>
      </div>
      <div class="right">
        <el-tag type="info" effect="plain">静态演示页</el-tag>
      </div>
    </div>

    <div class="ai-body">
      <div class="file-panel">
        <div class="panel-title">已上传文件</div>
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
            <el-button size="small" type="primary" plain>生成摘要</el-button>
            <el-button size="small" plain>提炼大纲</el-button>
            <el-button size="small" plain>关键结论</el-button>
          </div>
        </div>

        <div class="chat-window">
          <div v-for="msg in messages" :key="msg.id"
            :class="['msg-row', msg.role === 'user' ? 'is-user' : 'is-assistant']">
            <div class="bubble">
              {{ msg.content }}
            </div>
          </div>
        </div>

        <div class="chat-input">
          <el-input v-model="inputValue" type="textarea" :rows="3" resize="none"
            placeholder="请输入你的问题，例如：请总结这份文档的核心观点与行动项。" />
          <div class="actions">
            <span class="hint">当前为静态页面，后续可接入大模型接口</span>
            <el-button type="primary">发送</el-button>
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
import { computed, ref } from 'vue'
import Icon from '@/components/Icon.vue'

const files = ref([
  {
    id: 'f1',
    filename: '项目可行性评估报告.docx',
    fileType: 5,
    typeLabel: 'Word',
    sizeText: '1.28MB'
  },
  {
    id: 'f2',
    filename: '产品需求说明书.pdf',
    fileType: 4,
    typeLabel: 'PDF',
    sizeText: '2.03MB'
  },
  {
    id: 'f3',
    filename: '迭代复盘记录.md',
    fileType: 7,
    typeLabel: 'Markdown',
    sizeText: '46KB'
  }
])

const selectedFileId = ref(files.value[0].id)
const inputValue = ref('请基于当前文件，给出三段式摘要：背景、核心问题、下一步建议。')

const currentFile = computed(() => files.value.find((item) => item.id === selectedFileId.value))

const messages = ref([
  {
    id: 'm1',
    role: 'assistant',
    content:
      '已读取《项目可行性评估报告.docx》。你可以让我执行：全文总结、章节摘要、风险清单提取、行动项整理。'
  },
  {
    id: 'm2',
    role: 'user',
    content: '请用简洁语言总结这份文档。'
  },
  {
    id: 'm3',
    role: 'assistant',
    content:
      '总结：1）项目具备业务价值，但短期需控制实施范围；2）主要风险在数据质量与跨部门协同；3）建议按“试点-评估-扩展”三阶段推进。'
  }
])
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
