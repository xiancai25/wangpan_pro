const fs = require('fs');
const path = require('path');

class FileStorage {
  constructor() {
    this.baseDir = path.join(__dirname, '..', 'uploads');
    this.chunksDir = path.join(this.baseDir, 'chunks');
    this.filesDir = path.join(this.baseDir, 'files');
    
    this.ensureDirectories();
  }

  ensureDirectories() {
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
    if (!fs.existsSync(this.chunksDir)) {
      fs.mkdirSync(this.chunksDir, { recursive: true });
    }
    if (!fs.existsSync(this.filesDir)) {
      fs.mkdirSync(this.filesDir, { recursive: true });
    }
  }

  getChunkPath(fileMd5, chunkIndex) {
    const chunkDir = path.join(this.chunksDir, fileMd5);
    if (!fs.existsSync(chunkDir)) {
      fs.mkdirSync(chunkDir, { recursive: true });
    }
    return path.join(chunkDir, `${chunkIndex}`);
  }

  getFilePath(fileId, filename) {
    const fileDir = path.join(this.filesDir);
    const ext = path.extname(filename);
    return path.join(fileDir, `${fileId}${ext}`);
  }

  saveChunk(fileMd5, chunkIndex, fileBuffer) {
    const chunkPath = this.getChunkPath(fileMd5, chunkIndex);
    return new Promise((resolve, reject) => {
      fs.writeFile(chunkPath, fileBuffer, (error) => {
        if (error) {
          reject(error);
        } else {
          resolve(chunkPath);
        }
      });
    });
  }

  async mergeChunks(fileMd5, filename, totalChunks, fileId) {
    return new Promise((resolve, reject) => {
      try {
        const chunkDir = path.join(this.chunksDir, fileMd5);
        const outputPath = this.getFilePath(fileId, filename);
        
        console.log('开始合并文件:', outputPath);
        console.log('分片目录:', chunkDir);
        console.log('总分片数:', totalChunks);
        
        // 确保输出目录存在
        const outputDir = path.dirname(outputPath);
        if (!fs.existsSync(outputDir)) {
          fs.mkdirSync(outputDir, { recursive: true });
          console.log('创建输出目录:', outputDir);
        }
        
        // 检查分片目录是否存在
        if (!fs.existsSync(chunkDir)) {
          console.error('分片目录不存在:', chunkDir);
          reject(new Error('分片目录不存在'));
          return;
        }
        
        // 检查分片文件是否完整
        for (let i = 0; i < totalChunks; i++) {
          const chunkPath = path.join(chunkDir, `${i}`);
          if (!fs.existsSync(chunkPath)) {
            console.error('分片文件不存在:', chunkPath);
            reject(new Error(`分片 ${i} 不存在`));
            return;
          }
        }
        
        const writeStream = fs.createWriteStream(outputPath);
        
        writeStream.on('finish', () => {
          console.log('文件写入完成');
          // 清理临时分片
          this.cleanupChunks(fileMd5);
          console.log('分片清理完成');
          resolve(outputPath);
        });
        
        writeStream.on('error', (error) => {
          console.error('文件写入错误:', error);
          reject(error);
        });
        
        let currentChunk = 0;
        
        function writeNextChunk() {
          if (currentChunk >= totalChunks) {
            writeStream.end();
            return;
          }
          
          const chunkPath = path.join(chunkDir, `${currentChunk}`);
          console.log('读取分片:', chunkPath);
          
          try {
            const chunkBuffer = fs.readFileSync(chunkPath);
            console.log('分片大小:', chunkBuffer.length);
            
            const canContinue = writeStream.write(chunkBuffer);
            currentChunk++;
            
            if (canContinue) {
              writeNextChunk();
            } else {
              writeStream.once('drain', writeNextChunk);
            }
          } catch (error) {
            console.error('读取分片错误:', error);
            writeStream.destroy();
            reject(error);
          }
        }
        
        writeNextChunk();
        
      } catch (error) {
        console.error('合并文件错误:', error);
        reject(error);
      }
    });
  }

  cleanupChunks(fileMd5) {
    const chunkDir = path.join(this.chunksDir, fileMd5);
    if (fs.existsSync(chunkDir)) {
      try {
        fs.rmSync(chunkDir, { recursive: true, force: true });
      } catch (error) {
        console.error('Error cleaning up chunks:', error);
      }
    }
  }

  deleteFile(filePath) {
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
        return true;
      } catch (error) {
        console.error('Error deleting file:', error);
        return false;
      }
    }
    return false;
  }

  getFileSize(filePath) {
    if (fs.existsSync(filePath)) {
      const stats = fs.statSync(filePath);
      return stats.size;
    }
    return 0;
  }

  getFileMimeType(filename) {
    const ext = path.extname(filename).toLowerCase();
    const mimeTypes = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
      '.doc': 'application/msword',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.pdf': 'application/pdf',
      '.txt': 'text/plain',
      '.xls': 'application/vnd.ms-excel',
      '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      '.zip': 'application/zip',
      '.rar': 'application/x-rar-compressed',
      '.7z': 'application/x-7z-compressed'
    };
    return mimeTypes[ext] || 'application/octet-stream';
  }

  getFileInfo(filePath, filename) {
    if (fs.existsSync(filePath)) {
      const stats = fs.statSync(filePath);
      return {
        size: stats.size,
        mimeType: this.getFileMimeType(filename),
        createTime: stats.birthtime,
        updateTime: stats.mtime
      };
    }
    return null;
  }

  listFiles(directory = this.filesDir) {
    if (fs.existsSync(directory)) {
      return fs.readdirSync(directory);
    }
    return [];
  }

  getFileUrl(fileId, filename) {
    const ext = path.extname(filename);
    return `/uploads/files/${fileId}${ext}`;
  }
}

module.exports = new FileStorage();