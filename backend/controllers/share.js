const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const metadataStore = require('../utils/fileMetadataStore');
const fileStorage = require('../utils/fileStorage');

// 模拟分享数据库
const shares = new Map();
const sharesStorageFile = path.join(__dirname, '..', 'storage', 'shares.json');

// 模拟分享数据
const mockShares = [
  {
    id: 'share_1',
    shareId: 's1',
    fileId: 'file_1',
    filename: '工作记录.docx',
    fileType: 1,
    folderType: 0,
    shareType: 1,
    shareTime: new Date().toISOString(),
    expireTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    viewCount: 12,
    saveCount: 3,
    sharePassword: null,
    shareUser: '测试用户'
  },
  {
    id: 'share_2',
    shareId: 's2',
    fileId: 'file_3',
    filename: '风景.jpg',
    fileType: 2,
    folderType: 0,
    shareType: 2,
    shareTime: new Date().toISOString(),
    expireTime: null,
    viewCount: 25,
    saveCount: 8,
    sharePassword: '1234',
    shareUser: '测试用户'
  },
  {
    id: 'share_3',
    shareId: 's3',
    fileId: 'file_4',
    filename: '旅行.mp4',
    fileType: 3,
    folderType: 0,
    shareType: 1,
    shareTime: new Date().toISOString(),
    expireTime: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    viewCount: 42,
    saveCount: 15,
    sharePassword: null,
    shareUser: '测试用户'
  }
];

function saveSharesToDisk() {
  try {
    const data = Array.from(shares.values());
    fs.writeFileSync(sharesStorageFile, JSON.stringify(data, null, 2));
  } catch (error) {
    console.error('保存分享记录失败:', error);
  }
}

function loadSharesFromDisk() {
  try {
    const storageDir = path.dirname(sharesStorageFile);
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true });
    }

    if (!fs.existsSync(sharesStorageFile)) {
      mockShares.forEach((share) => shares.set(share.id, share));
      saveSharesToDisk();
      return;
    }

    const raw = fs.readFileSync(sharesStorageFile, 'utf8');
    const list = JSON.parse(raw || '[]');
    shares.clear();
    list.forEach((item) => {
      if (item && item.id) {
        shares.set(item.id, item);
      }
    });

    if (shares.size === 0) {
      mockShares.forEach((share) => shares.set(share.id, share));
      saveSharesToDisk();
    }
  } catch (error) {
    console.error('读取分享记录失败:', error);
    shares.clear();
    mockShares.forEach((share) => shares.set(share.id, share));
    saveSharesToDisk();
  }
}

loadSharesFromDisk();

function resolveExpireTime(validType, expireDate) {
  if (expireDate) {
    const dt = new Date(expireDate);
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }

  const daysMap = {
    '0': 1,
    '1': 7,
    '2': 30,
    '3': 0
  };

  const days = daysMap[String(validType)] ?? 7;
  if (days <= 0) return null;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function findShareByShareId(shareId) {
  return Array.from(shares.values()).find((item) => item.shareId === shareId) || null;
}

function verifyShareAccess(share, code) {
  if (!share) return { ok: false, msg: '分享不存在' };

  if (share.expireTime && new Date(share.expireTime).getTime() < Date.now()) {
    return { ok: false, msg: '分享已过期' };
  }

  const requiredCode = share.code || share.sharePassword;
  if (requiredCode && String(code || '') !== String(requiredCode)) {
    return { ok: false, msg: '提取码错误' };
  }

  return { ok: true };
}

// 获取分享列表
exports.loadShareList = (req, res) => {
  const { page = 1, pageSize = 20 } = req.query;
  
  const shareList = Array.from(shares.values()).sort(
    (a, b) => new Date(b.shareTime || b.createTime || 0).getTime() - new Date(a.shareTime || a.createTime || 0).getTime()
  );
  const start = (page - 1) * pageSize;
  const end = start + parseInt(pageSize);
  const paginatedShares = shareList.slice(start, end);
  const totalItems = shareList.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / parseInt(pageSize)));
  
  res.json({
    code: 2000,
    data: {
      list: paginatedShares,
      records: paginatedShares,
      total: totalItems,
      pages: totalPages,
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    },
    msg: '获取成功'
  });
};

// 分享文件
exports.shareFile = (req, res) => {
  const { fileId, shareType, validType, expireType, expireDate, sharePassword, code } = req.body;

  const file = metadataStore.getFile(fileId);
  if (!file) {
    return res.json({
      code: 5000,
      msg: '文件不存在，无法分享'
    });
  }

  const extractedCode = (code || sharePassword || '').trim();
  const expireTime = resolveExpireTime(validType ?? expireType, expireDate);
  
  const newShare = {
    id: `share_${Date.now()}`,
    shareId: uuidv4().substring(0, 8),
    fileId: file.id,
    filename: file.name,
    fileType: file.fileType || 10,
    folderType: 0,
    shareType: parseInt(shareType || (extractedCode ? 2 : 1)),
    shareTime: new Date().toISOString(),
    expireTime,
    viewCount: 0,
    saveCount: 0,
    sharePassword: extractedCode || null,
    code: extractedCode || null,
    shareUser: '测试用户',
    fileCover: file.url || ''
  };
  
  shares.set(newShare.id, newShare);
  saveSharesToDisk();
  
  res.json({
    code: 2000,
    data: newShare,
    msg: '分享成功'
  });
};

// 公开分享详情
exports.getPublicShare = (req, res) => {
  const { shareId } = req.params;
  const { code } = req.query;
  const share = findShareByShareId(shareId);
  const verifyResult = verifyShareAccess(share, code);

  if (!verifyResult.ok) {
    return res.json({
      code: 5000,
      msg: verifyResult.msg
    });
  }

  const file = metadataStore.getFile(share.fileId);
  if (!file) {
    return res.json({
      code: 5000,
      msg: '分享文件不存在'
    });
  }

  share.viewCount = (share.viewCount || 0) + 1;
  shares.set(share.id, share);
  saveSharesToDisk();

  return res.json({
    code: 2000,
    data: {
      shareId: share.shareId,
      fileId: share.fileId,
      filename: file.name,
      fileSize: file.size || 0,
      fileType: file.fileType || share.fileType || 10,
      fileCover: file.url || '',
      expireTime: share.expireTime,
      code: share.code || share.sharePassword || null,
      viewCount: share.viewCount || 0,
      saveCount: share.saveCount || 0
    },
    msg: '获取成功'
  });
};

// 公开分享下载
exports.downloadPublicShare = (req, res) => {
  const { shareId } = req.params;
  const { code } = req.query;
  const share = findShareByShareId(shareId);
  const verifyResult = verifyShareAccess(share, code);

  if (!verifyResult.ok) {
    return res.status(403).json({
      code: 5000,
      msg: verifyResult.msg
    });
  }

  const file = metadataStore.getFile(share.fileId);
  if (!file) {
    return res.status(404).json({
      code: 5000,
      msg: '分享文件不存在'
    });
  }

  const ext = path.extname(file.name);
  const filePath = path.join(__dirname, '..', 'uploads', 'files', `${file.id}${ext}`);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({
      code: 5000,
      msg: '文件不存在'
    });
  }

  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.name)}"`);
  res.setHeader('Content-Type', fileStorage.getFileMimeType(file.name));
  res.setHeader('Content-Length', file.size || fs.statSync(filePath).size);

  const readStream = fs.createReadStream(filePath);
  readStream.pipe(res);
};

// 取消分享
exports.cancelShare = (req, res) => {
  const { ids } = req.params;
  const shareIds = ids.split(',');
  
  shareIds.forEach(id => {
    shares.delete(id);
  });
  saveSharesToDisk();
  
  res.json({
    code: 2000,
    msg: '取消分享成功'
  });
};