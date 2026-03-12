const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const { clients, sendWebSocketMessage } = require('../websocket');
const WebSocket = require('ws');
const fileStorage = require('../utils/fileStorage');
const chunkUpload = require('../utils/chunkUpload');
const metadataStore = require('../utils/fileMetadataStore');

// 初始化默认数据
metadataStore.initializeDefaultData();

// 获取文件列表
exports.loadDataList = (req, res) => {
  const { page = 1, pageSize = 20, category, filePid = 'folder_0' } = req.query;
  const parentId = filePid;
  
  // 获取文件
  const allFiles = metadataStore.getFilesByParent(parentId);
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
  
  // 获取当前目录下的文件夹
  const currentFolders = metadataStore.getFoldersByParent(parentId);
  
  res.json({
    code: 2000,
    data: {
      list: [...currentFolders, ...paginatedFiles],
      total: filteredFiles.length + currentFolders.length,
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
        parentId: filePid || 'folder_0',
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
  const { folderName, parentId } = req.body;
  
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
    parentId: parentId || 'folder_0',
    userId: 'user_1',
    createTime: new Date().toISOString(),
    updateTime: new Date().toISOString()
  };
  
  metadataStore.addFolder(newFolder);
  
  res.json({
    code: 2000,
    data: newFolder,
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
  const { id, name, type } = req.body;
  
  if (type === 1) {
    // 重命名文件
    const file = metadataStore.getFile(id);
    if (!file) {
      return res.json({
        code: 5000,
        msg: '文件不存在'
      });
    }
    
    metadataStore.updateFile(id, { name });
    const updatedFile = metadataStore.getFile(id);
    
    res.json({
      code: 2000,
      data: updatedFile,
      msg: '重命名成功'
    });
  } else {
    // 重命名文件夹
    const folder = metadataStore.getFolder(id);
    if (!folder) {
      return res.json({
        code: 5000,
        msg: '文件夹不存在'
      });
    }
    
    metadataStore.updateFolder(id, { name });
    const updatedFolder = metadataStore.getFolder(id);
    
    res.json({
      code: 2000,
      data: updatedFolder,
      msg: '重命名成功'
    });
  }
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
  
  // 检查是文件还是文件夹
  const file = metadataStore.getFile(id);
  const folder = metadataStore.getFolder(id);
  
  if (file) {
    // 删除物理文件
    const ext = path.extname(file.name);
    const filePath = path.join(__dirname, '..', 'uploads', 'files', `${id}${ext}`);
    fileStorage.deleteFile(filePath);
    
    // 删除文件记录
    metadataStore.deleteFile(id);
  } else if (folder) {
    // 对于文件夹，删除其下所有文件
    const filesInFolder = metadataStore.getFilesByParent(id);
    filesInFolder.forEach(file => {
      const ext = path.extname(file.name);
      const filePath = path.join(__dirname, '..', 'uploads', 'files', `${file.id}${ext}`);
      fileStorage.deleteFile(filePath);
      metadataStore.deleteFile(file.id);
    });
    
    // 删除文件夹记录
    metadataStore.deleteFolder(id);
  } else {
    return res.json({
      code: 5000,
      msg: '文件或文件夹不存在'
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