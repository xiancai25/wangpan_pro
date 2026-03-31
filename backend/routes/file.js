const express = require('express');
const router = express.Router();
const multer = require('multer');
const fileController = require('../controllers/file');

// 文件上传配置
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    console.log('multer destination:', 'uploads/');
    cb(null, 'uploads/');
  },
  filename: function (req, file, cb) {
    console.log('multer filename:', Date.now() + '-' + file.originalname);
    cb(null, Date.now() + '-' + file.originalname);
  }
});
const upload = multer({ 
  storage, 
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB
    fieldSize: 100 * 1024 * 1024 // 100MB
  },
  fileFilter: function (req, file, cb) {
    console.log('multer fileFilter:', file);
    cb(null, true); // 接受所有文件
  }
});

// 测试文件上传路由
router.post('/testUpload', upload.any(), (req, res) => {
  console.log('测试文件上传请求收到');
  console.log('请求参数:', req.body);
  console.log('文件信息:', req.files);
  
  res.json({
    code: 2000,
    data: {
      message: '文件上传成功',
      body: req.body,
      files: req.files
    },
    msg: '上传成功'
  });
});

// 添加CORS头部的中间件
const addCorsHeaders = (req, res, next) => {
  const origin = req.headers.origin;
  const allowedOrigins = ['http://localhost:8001', 'http://localhost:4000'];
  if (allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, ignoreCancelToken');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  next();
};

// 文件相关路由
router.get('/loadDataList', fileController.loadDataList);
router.options('/uploadFile', addCorsHeaders, (req, res) => {
  res.status(200).send();
});
router.post('/uploadFile', addCorsHeaders, upload.any(), fileController.uploadFile);
router.post('/newFolder', fileController.newFolder);
router.get('/getFolderInfo', fileController.getFolderInfo);
router.put('/rename', fileController.rename);
router.get('/loadAllFolder', fileController.loadAllFolder);
router.put('/changeFileFolder', fileController.changeFileFolder);
router.delete('/delFile/:id', fileController.delFile);
router.get('/checkUploadedChunks', fileController.checkUploadedChunks);
router.get('/getFile/:fileId', fileController.getFile);
router.get('/getFile/:userId/:fileId', fileController.getFile);
router.get('/download/:fileId', fileController.downloadFile);

module.exports = router;