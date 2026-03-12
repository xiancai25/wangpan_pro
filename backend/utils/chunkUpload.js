const fs = require('fs');
const path = require('path');
const fileStorage = require('./fileStorage');

class ChunkUpload {
  constructor() {
    this.uploadedChunks = new Map();
  }

  addUploadedChunk(fileMd5, chunkIndex) {
    if (!this.uploadedChunks.has(fileMd5)) {
      this.uploadedChunks.set(fileMd5, new Set());
    }
    this.uploadedChunks.get(fileMd5).add(chunkIndex);
  }

  getUploadedChunks(fileMd5) {
    if (this.uploadedChunks.has(fileMd5)) {
      return Array.from(this.uploadedChunks.get(fileMd5)).map(Number);
    }
    return [];
  }

  hasAllChunks(fileMd5, totalChunks) {
    const chunks = this.getUploadedChunks(fileMd5);
    if (chunks.length !== totalChunks) {
      return false;
    }
    for (let i = 0; i < totalChunks; i++) {
      if (!chunks.includes(i)) {
        return false;
      }
    }
    return true;
  }

  async processChunk(req, res) {
    try {
      console.log('开始处理分片上传');
      console.log('请求参数:', req.body);
      console.log('文件信息:', req.files);
      console.log('文件字段:', req.file);
      console.log('是否有文件:', !!req.files && req.files.length > 0);
      
      const { filename, filePid, chunkIndex, chunks, fileMd5 } = req.body;
      
      let file;
      if (req.files && req.files.length > 0) {
        file = req.files[0];
      } else if (req.file) {
        file = req.file;
      } else {
        console.error('没有文件上传');
        throw new Error('没有文件上传');
      }
      
      console.log('文件信息:', file);
      console.log('文件路径:', file.path);
      console.log('文件大小:', file.size);
      
      if (!file.path) {
        console.error('文件路径不存在');
        throw new Error('文件路径不存在');
      }
      
      if (!require('fs').existsSync(file.path)) {
        console.error('文件不存在:', file.path);
        throw new Error('文件不存在');
      }
      
      // 读取文件内容
      let fileContent;
      try {
        fileContent = require('fs').readFileSync(file.path);
        console.log('文件内容类型:', typeof fileContent);
        console.log('文件内容长度:', fileContent ? fileContent.length : 0);
        console.log('文件内容是否为Buffer:', Buffer.isBuffer(fileContent));
      } catch (readError) {
        console.error('读取文件失败:', readError);
        throw new Error('读取文件失败: ' + readError.message);
      }
      
      if (!fileContent) {
        console.error('文件内容为undefined');
        throw new Error('文件内容为undefined');
      }
      
      if (fileContent.length === 0) {
        console.error('文件内容为空');
        throw new Error('文件内容为空');
      }
      
      // 保存分片
      console.log('保存分片:', fileMd5, chunkIndex);
      await fileStorage.saveChunk(fileMd5, chunkIndex, fileContent);
      console.log('分片保存成功');
      
      // 清理临时文件（multer创建的临时文件）
      if (file.path) {
        try {
          if (require('fs').existsSync(file.path)) {
            require('fs').unlinkSync(file.path);
            console.log('临时文件已清理:', file.path);
          }
        } catch (error) {
          console.error('清理临时文件失败:', error);
        }
      }
      
      // 记录已上传的分片
      this.addUploadedChunk(fileMd5, parseInt(chunkIndex));
      
      const uploadedChunks = this.getUploadedChunks(fileMd5);
      const allChunksUploaded = this.hasAllChunks(fileMd5, parseInt(chunks));
      
      console.log('已上传分片:', uploadedChunks);
      console.log('是否全部上传:', allChunksUploaded);
      
      if (allChunksUploaded) {
        // 所有分片上传完成，合并文件
        console.log('开始合并文件');
        const fileId = `file_${Date.now()}`;
        const outputPath = await fileStorage.mergeChunks(fileMd5, filename, parseInt(chunks), fileId);
        
        console.log('文件合并完成:', outputPath);
        
        // 清理分片记录
        this.uploadedChunks.delete(fileMd5);
        
        const fileInfo = fileStorage.getFileInfo(outputPath, filename);
        console.log('文件信息:', fileInfo);
        
        return {
          status: 'upload_finish',
          fileId,
          fileInfo
        };
      } else {
        // 分片上传中
        return {
          status: 'uploading',
          uploadedChunks,
          totalChunks: parseInt(chunks)
        };
      }
    } catch (error) {
      console.error('Error processing chunk:', error);
      throw error;
    }
  }

  checkUploadedChunks(fileMd5) {
    const uploadedChunks = this.getUploadedChunks(fileMd5);
    return {
      uploadedChunks,
      isUploaded: false
    };
  }

  cleanup(fileMd5) {
    this.uploadedChunks.delete(fileMd5);
    fileStorage.cleanupChunks(fileMd5);
  }
}

module.exports = new ChunkUpload();