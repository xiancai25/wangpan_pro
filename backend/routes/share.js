const express = require('express');
const router = express.Router();
const shareController = require('../controllers/share');

// 分享相关路由
router.get('/loadShareList', shareController.loadShareList);
router.post('/shareFile', shareController.shareFile);
router.delete('/cancelShare/:ids', shareController.cancelShare);

module.exports = router;