const { v4: uuidv4 } = require('uuid');

// 模拟分享数据库
const shares = new Map();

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

mockShares.forEach(share => shares.set(share.id, share));

// 获取分享列表
exports.loadShareList = (req, res) => {
  const { page = 1, pageSize = 20 } = req.query;
  
  const shareList = Array.from(shares.values());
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
  const { fileId, shareType, expireType, expireDate, sharePassword } = req.body;
  
  // 模拟文件信息
  const mockFile = {
    id: fileId,
    name: '测试文件',
    type: 1,
    folderType: 0
  };
  
  const newShare = {
    id: `share_${Date.now()}`,
    shareId: uuidv4().substring(0, 8),
    fileId: mockFile.id,
    filename: mockFile.name,
    fileType: mockFile.type,
    folderType: mockFile.folderType,
    shareType: parseInt(shareType),
    shareTime: new Date().toISOString(),
    expireTime: expireDate ? new Date(expireDate).toISOString() : null,
    viewCount: 0,
    saveCount: 0,
    sharePassword: sharePassword || null,
    shareUser: '测试用户'
  };
  
  shares.set(newShare.id, newShare);
  
  res.json({
    code: 2000,
    data: newShare,
    msg: '分享成功'
  });
};

// 取消分享
exports.cancelShare = (req, res) => {
  const { ids } = req.params;
  const shareIds = ids.split(',');
  
  shareIds.forEach(id => {
    shares.delete(id);
  });
  
  res.json({
    code: 2000,
    msg: '取消分享成功'
  });
};