const fs = require('fs');
const path = require('path');

class FileMetadataStore {
  constructor() {
    this.storageDir = path.join(__dirname, '..', 'storage');
    this.filesFile = path.join(this.storageDir, 'files.json');
    this.foldersFile = path.join(this.storageDir, 'folders.json');
    
    this.ensureStorage();
    this.loadData();
  }

  ensureStorage() {
    if (!fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true });
    }
    
    if (!fs.existsSync(this.filesFile)) {
      fs.writeFileSync(this.filesFile, JSON.stringify([], null, 2));
    }
    
    if (!fs.existsSync(this.foldersFile)) {
      fs.writeFileSync(this.foldersFile, JSON.stringify([], null, 2));
    }
  }

  loadData() {
    try {
      const filesData = fs.readFileSync(this.filesFile, 'utf8');
      const foldersData = fs.readFileSync(this.foldersFile, 'utf8');
      
      this.files = JSON.parse(filesData);
      this.folders = JSON.parse(foldersData);
    } catch (error) {
      console.error('Error loading metadata:', error);
      this.files = [];
      this.folders = [];
    }
  }

  saveData() {
    try {
      fs.writeFileSync(this.filesFile, JSON.stringify(this.files, null, 2));
      fs.writeFileSync(this.foldersFile, JSON.stringify(this.folders, null, 2));
      return true;
    } catch (error) {
      console.error('Error saving metadata:', error);
      return false;
    }
  }

  // 文件操作
  addFile(file) {
    this.files.push(file);
    return this.saveData();
  }

  updateFile(fileId, updates) {
    const index = this.files.findIndex(file => file.id === fileId);
    if (index !== -1) {
      this.files[index] = { ...this.files[index], ...updates, updateTime: new Date().toISOString() };
      return this.saveData();
    }
    return false;
  }

  deleteFile(fileId) {
    this.files = this.files.filter(file => file.id !== fileId);
    return this.saveData();
  }

  getFile(fileId) {
    return this.files.find(file => file.id === fileId);
  }

  getFilesByParent(parentId) {
    return this.files.filter(file => file.parentId === parentId);
  }

  // 文件夹操作
  addFolder(folder) {
    this.folders.push(folder);
    return this.saveData();
  }

  updateFolder(folderId, updates) {
    const index = this.folders.findIndex(folder => folder.id === folderId);
    if (index !== -1) {
      this.folders[index] = { ...this.folders[index], ...updates, updateTime: new Date().toISOString() };
      return this.saveData();
    }
    return false;
  }

  deleteFolder(folderId) {
    this.folders = this.folders.filter(folder => folder.id !== folderId);
    return this.saveData();
  }

  getFolder(folderId) {
    return this.folders.find(folder => folder.id === folderId);
  }

  getFoldersByParent(parentId) {
    return this.folders.filter(folder => folder.parentId === parentId);
  }

  getAllFolders() {
    return this.folders;
  }

  // 初始化默认数据
  initializeDefaultData() {
    // 检查是否已有数据
    if (this.folders.length === 0) {
      const rootFolder = {
        id: 'folder_0',
        name: '根目录',
        parentId: '0',
        userId: 'user_1',
        createTime: new Date().toISOString(),
        updateTime: new Date().toISOString()
      };
      
      const mockFolders = [
        {
          id: 'folder_1',
          name: '文档',
          parentId: 'folder_0',
          userId: 'user_1',
          createTime: new Date().toISOString(),
          updateTime: new Date().toISOString()
        },
        {
          id: 'folder_2',
          name: '图片',
          parentId: 'folder_0',
          userId: 'user_1',
          createTime: new Date().toISOString(),
          updateTime: new Date().toISOString()
        },
        {
          id: 'folder_3',
          name: '视频',
          parentId: 'folder_0',
          userId: 'user_1',
          createTime: new Date().toISOString(),
          updateTime: new Date().toISOString()
        },
        {
          id: 'folder_4',
          name: '音乐',
          parentId: 'folder_0',
          userId: 'user_1',
          createTime: new Date().toISOString(),
          updateTime: new Date().toISOString()
        }
      ];
      
      this.addFolder(rootFolder);
      mockFolders.forEach(folder => this.addFolder(folder));
      console.log('Default folders initialized');
    }
  }
}

module.exports = new FileMetadataStore();