const express = require('express');
const router = express.Router();
const aiController = require('../controllers/ai');

router.post('/summarize', aiController.summarizeFile);

module.exports = router;
