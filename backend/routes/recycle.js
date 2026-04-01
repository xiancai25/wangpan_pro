const express = require('express');
const router = express.Router();
const recycleController = require('../controllers/recycle');

// 回收站相关路由
router.get('/loadRecycleList', recycleController.loadRecycleList);
router.put('/recoverFile/:id', recycleController.recoverFile);
router.delete('/delFile/:id', recycleController.delFile);
router.delete('/clear', recycleController.clearRecycle);

module.exports = router;