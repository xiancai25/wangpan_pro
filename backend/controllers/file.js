const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const { clients, sendWebSocketMessage } = require('../websocket');
const WebSocket = require('ws');
const fileStorage = require('../utils/fileStorage');
const chunkUpload = require('../utils/chunkUpload');
const metadataStore = require('../utils/fileMetadataStore');
const recycleStore = require('../utils/recycleStore');

const ROOT_FOLDER_ID = 'folder_0';

function normalizeFolderId(folderId) {
  if (folderId === undefined || folderId === null || folderId === '' || folderId === '0' || folderId === 0) {
    return ROOT_FOLDER_ID;
  }
  return String(folderId);
}

function getFileTypeCode(file) {
  if (typeof file.fileType === 'number') return file.fileType;

  const ext = path.extname(file.name || '').toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext)) return 3;
  if (['.mp4', '.webm', '.mov'].includes(ext)) return 1;
  if (['.mp3', '.wav', '.flac'].includes(ext)) return 2;
  if (['.pdf'].includes(ext)) return 4;
  if (['.doc', '.docx'].includes(ext)) return 5;
  if (['.xls', '.xlsx'].includes(ext)) return 6;
  if (['.txt', '.md'].includes(ext)) return 7;
  if (['.js', '.ts', '.json', '.vue', '.html', '.css', '.scss', '.py', '.java', '.go', '.c', '.cpp'].includes(ext)) return 8;
  if (['.zip', '.rar', '.7z'].includes(ext)) return 9;

  const typeMap = {
    video: 1,
    music: 2,
    image: 3,
    code: 8,
    zip: 9,
    other: 10
  };

  if (file.type && typeMap[file.type] !== undefined) {
    return typeMap[file.type];
  }

  return 10;
}

function getFileCategoryCode(fileTypeCode) {
  if (fileTypeCode === 1) return 1;
  if (fileTypeCode === 2) return 2;
  if (fileTypeCode === 3) return 3;
  if ([4, 5, 6].includes(fileTypeCode)) return 4;
  return 5;
}

function getFileCover(file, fileTypeCode) {
  // 图片/视频优先使用源文件地址作为展示封面。
  if ([1, 3].includes(fileTypeCode)) {
    return file.url || '';
  }
  return '';
}

// 初始化默认数据
metadataStore.initializeDefaultData();

// 获取文件列表
exports.loadDataList = (req, res) => {
  const { page = 1, pageSize = 20, category, filePid = ROOT_FOLDER_ID } = req.query;
  const parentId = normalizeFolderId(filePid);

  // 根目录兼容历史数据：部分数据 parentId 为 0，部分为 folder_0
  const parentIds = parentId === ROOT_FOLDER_ID ? [ROOT_FOLDER_ID, '0'] : [parentId];

  // 获取文件
  const allFiles = metadataStore.files.filter(file => parentIds.includes(String(file.parentId)));
  let filteredFiles = [];
  
  // 过滤文件
  allFiles.forEach(file => {
    if (category && category !== 'all') {
      // 根据分类过滤
      switch(category) {
        case 'doc':
          if (['doc', 'docx', 'pdf', 'txt', 'excel', 'ppt'].includes(file.type)) {
            filteredFiles.push(file);
          }
          break;
        case 'image':
          if (file.type === 'image') {
            filteredFiles.push(file);
          }
          break;
        case 'video':
          if (file.type === 'video') {
            filteredFiles.push(file);
          }
          break;
        case 'music':
          if (file.type === 'music') {
            filteredFiles.push(file);
          }
          break;
        default:
          filteredFiles.push(file);
      }
    } else {
      filteredFiles.push(file);
    }
  });
  
  // 分页
  const start = (page - 1) * pageSize;
  const end = start + parseInt(pageSize);
  const paginatedFiles = filteredFiles.slice(start, end);
  
  // 获取当前目录下的文件夹（根目录统一读取 folder_0 下的子目录）
  const folderParentId = parentId === ROOT_FOLDER_ID ? ROOT_FOLDER_ID : parentId;
  const currentFolders = metadataStore.getFoldersByParent(folderParentId);

  const mappedFolders = currentFolders.map(folder => ({
    id: folder.id,
    filename: folder.name,
    folderType: 1,
    fileType: 0,
    filePid: folder.parentId,
    fileSize: 0,
    status: 2,
    updateTime: folder.updateTime,
    userId: folder.userId || 'user_1',
    nickname: '系统用户'
  }));

  const mappedFiles = paginatedFiles.map(file => {
    const fileTypeCode = getFileTypeCode(file);
    return ({
    id: file.id,
    filename: file.name,
    folderType: 0,
    fileType: fileTypeCode,
    fileCategory: getFileCategoryCode(fileTypeCode),
    filePid: file.parentId,
    fileSize: file.size || 0,
    status: 2,
    updateTime: file.updateTime,
    userId: file.userId || 'user_1',
    nickname: '系统用户',
    fileCover: getFileCover(file, fileTypeCode),
    url: file.url
  });
  });

  const listData = [...mappedFolders, ...mappedFiles];
  const totalItems = filteredFiles.length + currentFolders.length;
  const pages = Math.max(1, Math.ceil(totalItems / parseInt(pageSize)));
  
  res.json({
    code: 2000,
    data: {
      list: listData,
      records: listData,
      total: totalItems,
      pages,
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    },
    msg: '获取成功'
  });
};

// 上传文件
exports.uploadFile = async (req, res) => {
  console.log('文件上传请求收到');
  console.log('请求方法:', req.method);
  console.log('请求URL:', req.originalUrl);
  console.log('请求头:', req.headers);
  console.log('请求参数:', req.body);
  console.log('文件信息:', req.files);
  console.log('文件字段:', req.file);
  console.log('是否有文件:', !!req.files && req.files.length > 0);
  
  try {
    // 处理分片上传
    const result = await chunkUpload.processChunk(req, res);
    
    if (result.status === 'upload_finish') {
      // 所有分片上传完成，创建文件记录
      const { filename, filePid } = req.body;
      const { fileId, fileInfo } = result;
      
      // 确定文件类型
      const ext = path.extname(filename).toLowerCase();
      let fileType = 'other';
      if (['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext)) {
        fileType = 'image';
      } else if (['.mp4', '.webm', '.mov'].includes(ext)) {
        fileType = 'video';
      } else if (['.mp3', '.wav', '.flac'].includes(ext)) {
        fileType = 'music';
      } else if (['.doc', '.docx', '.pdf', '.txt', '.xls', '.xlsx', '.ppt', '.pptx'].includes(ext)) {
        fileType = 'doc';
      } else if (['.zip', '.rar', '.7z'].includes(ext)) {
        fileType = 'zip';
      }
      
      const newFile = {
        id: fileId,
        name: filename || 'unknown_file',
        size: fileInfo.size,
        type: fileType,
        parentId: normalizeFolderId(filePid),
        userId: 'user_1',
        createTime: new Date().toISOString(),
        updateTime: new Date().toISOString(),
        url: fileStorage.getFileUrl(fileId, filename)
      };
      
      metadataStore.addFile(newFile);
      
      // 发送WebSocket消息
      if (sendWebSocketMessage) {
        sendWebSocketMessage('user_1', 'file_uploaded', newFile);
      }
      
      // 返回符合前端预期的响应格式
      res.json({
        code: 2000,
        data: {
          id: newFile.id,
          status: 'upload_finish'
        },
        msg: '上传成功'
      });
    } else {
      // 分片上传中
      res.json({
        code: 2000,
        data: {
          status: 'uploading',
          uploadedChunks: result.uploadedChunks,
          totalChunks: result.totalChunks
        },
        msg: '分片上传成功'
      });
    }
  } catch (error) {
    console.error('文件上传错误:', error);
    res.json({
      code: 5000,
      msg: '上传失败: ' + error.message
    });
  }
};

// 新建文件夹
exports.newFolder = (req, res) => {
  const folderName = String(req.body?.folderName || req.body?.filename || '').trim();
  const parentId = normalizeFolderId(req.body?.parentId || req.body?.filePid || ROOT_FOLDER_ID);

  if (!folderName) {
    return res.json({
      code: 5000,
      msg: '文件夹名称不能为空'
    });
  }
  
  // 检查文件夹是否已存在
  const existingFolders = metadataStore.getFoldersByParent(parentId);
  const folderExists = existingFolders.some(folder => folder.name === folderName);
  
  if (folderExists) {
    return res.json({
      code: 5000,
      msg: '文件夹已存在'
    });
  }
  
  const newFolder = {
    id: `folder_${Date.now()}`,
    name: folderName,
    parentId,
    userId: 'user_1',
    createTime: new Date().toISOString(),
    updateTime: new Date().toISOString()
  };
  
  metadataStore.addFolder(newFolder);
  
  res.json({
    code: 2000,
    data: {
      id: newFolder.id,
      filename: newFolder.name,
      folderType: 1,
      fileType: 0,
      filePid: newFolder.parentId,
      fileSize: 0,
      status: 2,
      updateTime: newFolder.updateTime,
      userId: newFolder.userId,
      nickname: '系统用户'
    },
    msg: '创建成功'
  });
};

// 获取文件夹信息
exports.getFolderInfo = (req, res) => {
  const { id } = req.query;
  
  const folder = metadataStore.getFolder(id);
  
  if (!folder) {
    return res.json({
      code: 5000,
      msg: '文件夹不存在'
    });
  }
  
  res.json({
    code: 2000,
    data: folder,
    msg: '获取成功'
  });
};

// 重命名文件/文件夹
exports.rename = (req, res) => {
  const id = req.body?.id;
  const folderType = Number(req.body?.folderType);
  const rawFilename = String(req.body?.filename || req.body?.name || '').trim();

  if (!id || !rawFilename) {
    return res.json({
      code: 5000,
      msg: '参数错误'
    });
  }

  const isFolder = folderType === 1 || String(id).startsWith('folder_');

  if (isFolder) {
    const folder = metadataStore.getFolder(id);
    if (!folder) {
      return res.json({
        code: 5000,
        msg: '文件夹不存在'
      });
    }

    metadataStore.updateFolder(id, { name: rawFilename });
    const updatedFolder = metadataStore.getFolder(id);

    return res.json({
      code: 2000,
      data: {
        id: updatedFolder.id,
        filename: updatedFolder.name,
        folderType: 1,
        fileType: 0,
        filePid: updatedFolder.parentId,
        fileSize: 0,
        status: 2,
        updateTime: updatedFolder.updateTime,
        userId: updatedFolder.userId || 'user_1',
        nickname: '系统用户'
      },
      msg: '重命名成功'
    });
  }

  const file = metadataStore.getFile(id);
  if (!file) {
    return res.json({
      code: 5000,
      msg: '文件不存在'
    });
  }

  const ext = path.extname(file.name || '');
  const fileName = ext && !rawFilename.endsWith(ext) ? `${rawFilename}${ext}` : rawFilename;
  metadataStore.updateFile(id, { name: fileName });
  const updatedFile = metadataStore.getFile(id);
  const fileTypeCode = getFileTypeCode(updatedFile);

  return res.json({
    code: 2000,
    data: {
      id: updatedFile.id,
      filename: updatedFile.name,
      folderType: 0,
      fileType: fileTypeCode,
      fileCategory: getFileCategoryCode(fileTypeCode),
      filePid: updatedFile.parentId,
      fileSize: updatedFile.size || 0,
      status: 2,
      updateTime: updatedFile.updateTime,
      userId: updatedFile.userId || 'user_1',
      nickname: '系统用户',
      fileCover: getFileCover(updatedFile, fileTypeCode),
      url: updatedFile.url
    },
    msg: '重命名成功'
  });
};

// 获取所有文件夹
exports.loadAllFolder = (req, res) => {
  const { parentId = 'folder_0' } = req.query;
  
  const allFolders = [];
  
  // 递归获取所有子文件夹
  const getSubFolders = (id) => {
    const subFolders = metadataStore.getFoldersByParent(id);
    subFolders.forEach(folder => {
      allFolders.push(folder);
      getSubFolders(folder.id);
    });
  };
  
  getSubFolders(parentId);
  
  res.json({
    code: 2000,
    data: allFolders,
    msg: '获取成功'
  });
};

// 移动文件/文件夹
exports.changeFileFolder = (req, res) => {
  const { id, newFolderId, type } = req.body;
  
  if (type === 1) {
    // 移动文件
    const file = metadataStore.getFile(id);
    if (!file) {
      return res.json({
        code: 5000,
        msg: '文件不存在'
      });
    }
    
    metadataStore.updateFile(id, { parentId: newFolderId });
    const updatedFile = metadataStore.getFile(id);
    
    res.json({
      code: 2000,
      data: updatedFile,
      msg: '移动成功'
    });
  } else {
    // 移动文件夹
    const folder = metadataStore.getFolder(id);
    if (!folder) {
      return res.json({
        code: 5000,
        msg: '文件夹不存在'
      });
    }
    
    metadataStore.updateFolder(id, { parentId: newFolderId });
    const updatedFolder = metadataStore.getFolder(id);
    
    res.json({
      code: 2000,
      data: updatedFolder,
      msg: '移动成功'
    });
  }
};

// 删除文件/文件夹
exports.delFile = (req, res) => {
  const { id } = req.params;
  const ids = recycleStore.toArray(id);

  if (!ids.length) {
    return res.json({
      code: 5000,
      msg: '缺少删除文件ID'
    });
  }

  let hitCount = 0;

  ids.forEach((itemId) => {
    const file = metadataStore.getFile(itemId);
    const folder = metadataStore.getFolder(itemId);

    if (file) {
      hitCount += 1;
      recycleStore.add({
        id: `recycle_${Date.now()}_${file.id}`,
        fileId: file.id,
        filename: file.name,
        fileType: getFileTypeCode(file),
        fileSize: file.size || 0,
        folderType: 0,
        filePid: normalizeFolderId(file.parentId),
        userId: file.userId || 'user_1',
        createTime: new Date().toISOString(),
        originCreateTime: file.createTime,
        rawType: file.type,
        url: file.url || ''
      });

      metadataStore.deleteFile(file.id);
      return;
    }

    if (folder) {
      hitCount += 1;
      recycleStore.add({
        id: `recycle_${Date.now()}_${folder.id}`,
        fileId: folder.id,
        filename: folder.name,
        fileType: 0,
        fileSize: 0,
        folderType: 1,
        filePid: normalizeFolderId(folder.parentId),
        userId: folder.userId || 'user_1',
        createTime: new Date().toISOString(),
        originCreateTime: folder.createTime,
        rawType: 'folder'
      });

      metadataStore.deleteFolder(folder.id);
    }
  });

  if (hitCount === 0) {
    return res.json({
      code: 5000,
      msg: '未找到可删除的文件或文件夹'
    });
  }
  
  res.json({
    code: 2000,
    msg: '删除成功'
  });
};

// 检查已上传的文件块
exports.checkUploadedChunks = (req, res) => {
  const { fileMd5 } = req.query;
  
  const result = chunkUpload.checkUploadedChunks(fileMd5);
  
  res.json({
    code: 2000,
    data: result,
    msg: '获取成功'
  });
};

// 下载文件
exports.downloadFile = (req, res) => {
  const { fileId } = req.params;
  
  // 查找文件
  const file = metadataStore.getFile(fileId);
  if (!file) {
    return res.json({
      code: 5000,
      msg: '文件不存在'
    });
  }
  
  // 构建文件路径
  const ext = path.extname(file.name);
  const filePath = path.join(__dirname, '..', 'uploads', 'files', `${fileId}${ext}`);
  
  // 检查文件是否存在
  if (!fs.existsSync(filePath)) {
    return res.json({
      code: 5000,
      msg: '文件不存在'
    });
  }
  
  // 设置响应头
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.name)}"`);
  res.setHeader('Content-Type', fileStorage.getFileMimeType(file.name));
  res.setHeader('Content-Length', file.size);
  
  // 读取并发送文件
  const readStream = fs.createReadStream(filePath);
  readStream.pipe(res);
  
  readStream.on('error', (error) => {
    console.error('文件读取错误:', error);
    res.status(500).json({
      code: 5000,
      msg: '文件读取失败'
    });
  });
};

// 预览文件（内联打开）
exports.getFile = (req, res) => {
  const { fileId } = req.params;

  // 查找文件
  const file = metadataStore.getFile(fileId);
  if (!file) {
    return res.status(404).json({
      code: 5000,
      msg: '文件不存在'
    });
  }

  // 构建文件路径
  const ext = path.extname(file.name);
  const filePath = path.join(__dirname, '..', 'uploads', 'files', `${fileId}${ext}`);

  // 检查文件是否存在
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({
      code: 5000,
      msg: '文件不存在'
    });
  }

  // 预览模式：inline 而非 attachment
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(file.name)}"`);
  res.setHeader('Content-Type', fileStorage.getFileMimeType(file.name));
  res.setHeader('Content-Length', file.size);

  const readStream = fs.createReadStream(filePath);
  readStream.pipe(res);

  readStream.on('error', (error) => {
    console.error('文件读取错误:', error);
    if (!res.headersSent) {
      res.status(500).json({
        code: 5000,
        msg: '文件读取失败'
      });
    }
  });
};