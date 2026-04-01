const fs = require('fs');
const path = require('path');
const OpenAI = require('openai');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const metadataStore = require('../utils/fileMetadataStore');

const MAX_CONTEXT_CHARS = 12000;
let openaiClient = null;

function toPlainStructuredText(text = '') {
  return String(text)
    // remove code fences
    .replace(/```[\s\S]*?```/g, '')
    // horizontal rules
    .replace(/^\s*---+\s*$/gm, '')
    // headings like ### 标题
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    // markdown emphasis markers
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/_(.*?)_/g, '$1')
    // inline code
    .replace(/`([^`]+)`/g, '$1')
    // table pipes -> readable separator
    .replace(/\|/g, ' | ')
    // collapse excessive empty lines
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getFilePath(file) {
  const ext = path.extname(file.name || '');
  return path.join(__dirname, '..', 'uploads', 'files', `${file.id}${ext}`);
}

async function extractText(filePath, ext) {
  const lowerExt = ext.toLowerCase();

  if (lowerExt === '.md' || lowerExt === '.txt') {
    return fs.readFileSync(filePath, 'utf8');
  }

  if (lowerExt === '.pdf') {
    const pdfBuffer = fs.readFileSync(filePath);
    const parsed = await pdfParse(pdfBuffer);
    return parsed.text || '';
  }

  if (lowerExt === '.docx') {
    const result = await mammoth.extractRawText({ path: filePath });
    return result.value || '';
  }

  throw new Error('当前仅支持 .docx / .pdf / .md / .txt 文件');
}

function getClient() {
  if (openaiClient) return openaiClient;

  const apiKey = process.env.DASHSCOPE_API_KEY || process.env.QWEN_API_KEY;
  if (!apiKey) {
    throw new Error('未配置DASHSCOPE_API_KEY或QWEN_API_KEY');
  }

  let baseURL =
    process.env.QWEN_BASE_URL ||
    process.env.QWEN_ENDPOINT ||
    'https://dashscope.aliyuncs.com/api/v2/apps/protocols/compatible-mode/v1';

  // 兼容旧配置：如果填写了 chat/completions 完整地址，则回退到基地址。
  if (baseURL.includes('/chat/completions')) {
    baseURL = baseURL.replace(/\/chat\/completions\/?$/, '');
  }

  openaiClient = new OpenAI({
    apiKey,
    baseURL,
    timeout: Number(process.env.QWEN_TIMEOUT_MS || 120000)
  });

  return openaiClient;
}

async function callQwenWithStream(inputText) {
  const client = getClient();
  const model = process.env.QWEN_MODEL || 'qwen3.5-plus';

  const stream = await client.responses.create({
    model,
    input: inputText,
    stream: true
  });

  let answer = '';
  for await (const event of stream) {
    if (event.type === 'response.output_text.delta') {
      answer += event.delta || '';
    } else if (event.type === 'response.completed' && !answer) {
      const outputText = event?.response?.output_text;
      if (outputText) {
        answer = outputText;
      }
    }
  }

  return answer || '未获取到模型回复';
}

exports.summarizeFile = async (req, res) => {
  try {
    const { fileId, prompt } = req.body || {};
    if (!fileId) {
      return res.json({ code: 5000, msg: '缺少fileId' });
    }

    const file = metadataStore.getFile(fileId);
    if (!file) {
      return res.json({ code: 5000, msg: '文件不存在' });
    }

    const ext = path.extname(file.name || '');
    const filePath = getFilePath(file);
    if (!fs.existsSync(filePath)) {
      return res.json({ code: 5000, msg: '文件内容不存在' });
    }

    const rawText = await extractText(filePath, ext);
    const context = String(rawText || '').slice(0, MAX_CONTEXT_CHARS);
    if (!context.trim()) {
      return res.json({ code: 5000, msg: '文件内容为空或无法提取文本' });
    }

    const userPrompt =
      prompt ||
      '请总结这份文件的核心内容，输出结构为：1. 文件主题 2. 三点关键信息 3. 可执行建议。';

    const modelInput = [
      '你是文档分析助手，请使用中文回答。',
      '请以简洁、结构化方式输出，避免编造。',
      '严格要求：不要使用Markdown语法，不要使用标题井号、加粗符号、表格管道符和代码块。',
      '请仅返回纯文本结构化内容，可使用阿拉伯数字和短横线分条。',
      '',
      `文件名: ${file.name}`,
      `用户问题: ${userPrompt}`,
      '',
      '以下是文件内容（可能截断）:',
      context
    ].join('\n');

    const answer = await callQwenWithStream(modelInput);
    const plainAnswer = toPlainStructuredText(answer);

    return res.json({
      code: 2000,
      data: {
        fileId,
        filename: file.name,
        answer: plainAnswer
      },
      msg: '总结成功'
    });
  } catch (error) {
    console.error('AI总结失败:', error);
    return res.json({
      code: 5000,
      msg: error.message || 'AI总结失败'
    });
  }
};
