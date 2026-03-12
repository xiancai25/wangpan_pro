const express = require('express');
const router = express.Router();
const userController = require('../controllers/user');

// 用户相关路由
router.post('/sendEmailCode', userController.sendEmailCode);
router.post('/register', userController.register);
router.post('/login', userController.login);
router.get('/getUseSpace', userController.getUseSpace);
router.post('/resetPwd', userController.resetPwd);
router.post('/updateUserAvatar', userController.updateUserAvatar);
router.post('/updatePassword', userController.updatePassword);
router.post('/logout', userController.logout);
router.post('/refreshToken', userController.refreshToken);

module.exports = router;