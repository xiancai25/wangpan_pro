const express = require('express');
const cors = require('cors');
const http = require('http');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const userRoutes = require('./routes/user');
const fileRoutes = require('./routes/file');
const shareRoutes = require('./routes/share');
const recycleRoutes = require('./routes/recycle');
const aiRoutes = require('./routes/ai');
const { initWebSocketServer } = require('./websocket');
const { initMySQLSchema } = require('./db/mysql');

const app = express();
const server = http.createServer(app);

initWebSocketServer(server);

// 记录所有请求的中间件
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  console.log('请求头:', req.headers);
  
  if (req.method === 'POST' || req.method === 'PUT') {
    const oldWrite = res.write;
    const oldEnd = res.end;
    const chunks = [];
    
    res.write = function(chunk) {
      chunks.push(chunk);
      return oldWrite.apply(res, arguments);
    };
    
    res.end = function(chunk) {
      if (chunk) {
        chunks.push(chunk);
      }
      
      console.log(`响应状态码: ${res.statusCode}`);
      
      return oldEnd.apply(res, arguments);
    };
  }
  
  next();
});

// 中间件
app.use(cors({
  origin: ['http://localhost:8001', 'http://localhost:4000'],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'ignoreCancelToken'],
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 静态文件服务
app.use(express.static('.'));

// 上传文件访问服务
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// 路由
app.use('/', userRoutes);
app.use('/file', fileRoutes);
app.use('/share', shareRoutes);
app.use('/recycle', recycleRoutes);
app.use('/ai', aiRoutes);

// 启动服务器
const PORT = process.env.PORT || 3000;

async function startServer() {
  await initMySQLSchema();
  server.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
    console.log(`WebSocket server is running on ws://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('服务启动失败:', error.message);
  process.exit(1);
});
