const express = require('express');
const router = express.Router();
const multer = require('multer');
const userController = require('../controllers/user');

const upload = multer({ storage: multer.memoryStorage() });

// 用户相关路由
router.get('/checkCode', userController.checkCode);
router.post('/sendEmailCode', userController.sendEmailCode);
router.post('/register', userController.register);
router.post('/login', userController.login);
router.get('/getUseSpace', userController.getUseSpace);
router.post('/resetPwd', userController.resetPwd);
router.post('/updateUserAvatar', upload.single('avatar'), userController.updateUserAvatar);
router.get('/getAvatar/:userId', userController.getAvatar);
router.post('/updatePassword', userController.updatePassword);
router.post('/logout', userController.logout);
router.post('/refreshToken', userController.refreshToken);

module.exports = router;