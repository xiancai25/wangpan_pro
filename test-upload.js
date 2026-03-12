const fs = require('fs');
const path = require('path');
const axios = require('axios');
const FormData = require('form-data');

async function testFileUpload() {
  console.log('开始测试文件上传...');
  
  try {
    // 读取测试文件
    const testFilePath = path.join(__dirname, '测试文件.txt');
    if (!fs.existsSync(testFilePath)) {
      // 创建测试文件
      fs.writeFileSync(testFilePath, '这是一个测试文件，用于验证文件上传功能。', 'utf8');
      console.log('创建测试文件:', testFilePath);
    }
    
    // 准备表单数据
    const formData = new FormData();
    formData.append('file', fs.createReadStream(testFilePath));
    formData.append('filename', '测试文件.txt');
    formData.append('filePid', 'folder_0');
    formData.append('chunkIndex', '0');
    formData.append('chunks', '1');
    formData.append('fileMd5', 'test_md5_' + Date.now());
    
    // 发送上传请求
    const response = await axios.post('http://localhost:3000/file/uploadFile', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      },
      timeout: 30000
    });
    
    console.log('上传响应:', response.data);
    
    if (response.data.code === 2000) {
      console.log('文件上传成功！');
    } else {
      console.log('文件上传失败:', response.data.msg);
    }
    
  } catch (error) {
    console.error('测试上传失败:', error.message);
    if (error.response) {
      console.error('响应数据:', error.response.data);
    }
  } finally {
    // 清理测试文件
    const testFilePath = path.join(__dirname, '测试文件.txt');
    if (fs.existsSync(testFilePath)) {
      fs.unlinkSync(testFilePath);
      console.log('清理测试文件');
    }
  }
}

// 运行测试
testFileUpload();
