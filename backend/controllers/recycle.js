// 模拟回收站数据库
const recycleBin = new Map();

// 模拟回收站数据
const mockRecycleItems = [
  {
    id: 'recycle_1',
    fileId: 'file_5',
    filename: '背景音乐.mp3',
    fileType: 4,
    folderType: 0,
    size: 8192000,
    deleteTime: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    originalPath: '/音乐/背景音乐.mp3',
    userId: 'user_1'
  },
  {
    id: 'recycle_2',
    fileId: 'file_2',
    filename: '项目计划.xlsx',
    fileType: 1,
    folderType: 0,
    size: 2048000,
    deleteTime: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    originalPath: '/文档/项目计划.xlsx',
    userId: 'user_1'
  }
];

mockRecycleItems.forEach(item => recycleBin.set(item.id, item));

// 获取回收站文件列表
exports.loadRecycleList = (req, res) => {
  const { page = 1, pageSize = 20 } = req.query;
  
  const recycleList = Array.from(recycleBin.values());
  const start = (page - 1) * pageSize;
  const end = start + parseInt(pageSize);
  const paginatedItems = recycleList.slice(start, end);
  
  res.json({
    code: 2000,
    data: {
      list: paginatedItems,
      total: recycleList.length,
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    },
    msg: '获取成功'
  });
};

// 恢复文件
exports.recoverFile = (req, res) => {
  const { id } = req.params;
  
  if (!recycleBin.has(id)) {
    return res.json({
      code: 5000,
      msg: '文件不存在'
    });
  }
  
  recycleBin.delete(id);
  
  res.json({
    code: 2000,
    msg: '恢复成功'
  });
};

// 永久删除文件
exports.delFile = (req, res) => {
  const { id } = req.params;
  
  if (!recycleBin.has(id)) {
    return res.json({
      code: 5000,
      msg: '文件不存在'
    });
  }
  
  recycleBin.delete(id);
  
  res.json({
    code: 2000,
    msg: '删除成功'
  });
};