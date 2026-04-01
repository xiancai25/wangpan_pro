const metadataStore = require('../utils/fileMetadataStore');
const recycleStore = require('../utils/recycleStore');

// 获取回收站文件列表
exports.loadRecycleList = (req, res) => {
  const { page = 1, pageSize = 20 } = req.query;
  
  const recycleList = recycleStore.list();
  const start = (page - 1) * pageSize;
  const end = start + parseInt(pageSize);
  const paginatedItems = recycleList.slice(start, end);
  
  res.json({
    code: 2000,
    data: {
      list: paginatedItems,
      records: paginatedItems,
      total: recycleList.length,
      pages: Math.max(1, Math.ceil(recycleList.length / parseInt(pageSize))),
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    },
    msg: '获取成功'
  });
};

// 恢复文件
exports.recoverFile = (req, res) => {
  const { id } = req.params;
  const ids = recycleStore.toArray(id);

  ids.forEach((rid) => {
    const item = recycleStore.get(rid);
    if (!item) return;

    if (item.folderType === 1) {
      metadataStore.addFolder({
        id: item.fileId,
        name: item.filename,
        parentId: item.filePid || 'folder_0',
        userId: item.userId || 'user_1',
        createTime: item.createTime,
        updateTime: new Date().toISOString()
      });
    } else {
      metadataStore.addFile({
        id: item.fileId,
        name: item.filename,
        size: item.fileSize || 0,
        type: item.rawType || 'other',
        parentId: item.filePid || 'folder_0',
        userId: item.userId || 'user_1',
        createTime: item.originCreateTime || item.createTime,
        updateTime: new Date().toISOString(),
        url: item.url || ''
      });
    }

    recycleStore.remove(rid);
  });
  
  res.json({
    code: 2000,
    msg: '恢复成功'
  });
};

// 永久删除文件
exports.delFile = (req, res) => {
  const { id } = req.params;
  recycleStore.remove(id);
  
  res.json({
    code: 2000,
    msg: '删除成功'
  });
};

// 清空回收站
exports.clearRecycle = (req, res) => {
  const allIds = recycleStore.list().map((item) => item.id);
  if (allIds.length > 0) {
    recycleStore.remove(allIds);
  }

  res.json({
    code: 2000,
    msg: '清空成功'
  });
};