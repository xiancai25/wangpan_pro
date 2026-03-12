const WebSocket = require('ws');

// WebSocket 配置
const WS_CONFIG = {
  heartbeatInterval: 30000,
  heartbeatTimeout: 10000,
  maxMissedHeartbeats: 3,
  pingInterval: 25000
};

// 客户端连接信息存储
const clients = new Map();

// 初始化 WebSocket 服务器
function initWebSocketServer(server) {
  const wss = new WebSocket.Server({ server, clientTracking: true });

  wss.on('connection', (ws, req) => {
    const clientId = req.headers['sec-websocket-key'];
    const clientIp = req.socket.remoteAddress;
    
    const clientInfo = {
      ws,
      clientId,
      clientIp,
      lastPongTime: Date.now(),
      missedHeartbeats: 0,
      isAlive: true,
      uploadSession: null
    };
    
    clients.set(clientId, clientInfo);
    console.log(`[${new Date().toISOString()}] Client connected: ${clientId} from ${clientIp}`);

    ws.send(JSON.stringify({ 
      type: 'upload_init', 
      data: { 
        message: '上传通道已准备好',
        clientId,
        serverTime: Date.now()
      } 
    }));

    const heartbeatInterval = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        const timeSinceLastPong = Date.now() - clientInfo.lastPongTime;
        
        if (timeSinceLastPong > WS_CONFIG.heartbeatTimeout) {
          clientInfo.missedHeartbeats++;
          console.log(`Client ${clientId} missed heartbeat (${clientInfo.missedHeartbeats}/${WS_CONFIG.maxMissedHeartbeats})`);
          
          if (clientInfo.missedHeartbeats >= WS_CONFIG.maxMissedHeartbeats) {
            console.log(`Client ${clientId} connection lost, terminating...`);
            terminateClient(clientId, 'heartbeat_timeout');
            return;
          }
        } else {
          clientInfo.missedHeartbeats = 0;
        }
        
        ws.send(JSON.stringify({ type: 'ping', timestamp: Date.now() }));
      }
    }, WS_CONFIG.pingInterval);

    ws.on('message', (message) => {
      try {
        const data = JSON.parse(message);
        
        if (data.type === 'pong') {
          clientInfo.lastPongTime = Date.now();
          clientInfo.missedHeartbeats = 0;
          clientInfo.isAlive = true;
          
          if (data.timestamp) {
            const latency = Date.now() - data.timestamp;
            if (latency > 1000) {
              console.log(`Client ${clientId} high latency: ${latency}ms`);
            }
          }
          return;
        }
        
        if (data.type === 'upload_start') {
          clientInfo.uploadSession = {
            fileId: data.fileId,
            filename: data.filename,
            totalSize: data.totalSize,
            startTime: Date.now(),
            uploadedChunks: 0,
            totalChunks: data.totalChunks || 0
          };
          console.log(`Upload session started for ${data.filename} (${data.fileId})`);
          ws.send(JSON.stringify({ 
            type: 'upload_session_ready', 
            data: { 
              fileId: data.fileId,
              message: '上传会话已建立'
            } 
          }));
          return;
        }
        
        if (data.type === 'upload_progress') {
          if (clientInfo.uploadSession) {
            clientInfo.uploadSession.uploadedChunks = data.uploadedChunks || 0;
            const progress = clientInfo.uploadSession.totalChunks > 0 
              ? ((clientInfo.uploadSession.uploadedChunks / clientInfo.uploadSession.totalChunks) * 100).toFixed(2)
              : 0;
            
            console.log(`Upload progress: ${data.filename || 'unknown'} - ${progress}%`);
            
            ws.send(JSON.stringify({ 
              type: 'upload_progress_ack', 
              data: { 
                fileId: data.fileId,
                progress: parseFloat(progress),
                uploadedChunks: clientInfo.uploadSession.uploadedChunks,
                totalChunks: clientInfo.uploadSession.totalChunks
              } 
            }));
          }
          return;
        }
        
        if (data.type === 'upload_complete') {
          if (clientInfo.uploadSession) {
            const duration = Date.now() - clientInfo.uploadSession.startTime;
            console.log(`Upload completed: ${clientInfo.uploadSession.filename} in ${duration}ms`);
            
            ws.send(JSON.stringify({ 
              type: 'upload_complete_ack', 
              data: { 
                fileId: data.fileId,
                filename: clientInfo.uploadSession.filename,
                duration,
                message: '文件上传完成'
              } 
            }));
            
            clientInfo.uploadSession = null;
          }
          return;
        }
        
        if (data.type === 'upload_error') {
          console.error(`Upload error for ${data.fileId}:`, data.error);
          if (clientInfo.uploadSession) {
            clientInfo.uploadSession = null;
          }
          return;
        }
        
        console.log('Received message:', data);
        
      } catch (error) {
        console.error('WebSocket message error:', error);
        ws.send(JSON.stringify({ 
          type: 'error', 
          data: { message: '消息处理失败', error: error.message } 
        }));
      }
    });

    ws.on('close', (code, reason) => {
      clearInterval(heartbeatInterval);
      clients.delete(clientId);
      console.log(`[${new Date().toISOString()}] Client disconnected: ${clientId}, code: ${code}, reason: ${reason}`);
    });

    ws.on('error', (error) => {
      console.error(`WebSocket error for client ${clientId}:`, error);
      clearInterval(heartbeatInterval);
      clients.delete(clientId);
    });

    ws.send(JSON.stringify({ 
      type: 'connection_ready', 
      data: { 
        message: '连接已建立，可以开始传输',
        heartbeatInterval: WS_CONFIG.heartbeatInterval
      } 
    }));
  });

  return wss;
}

function terminateClient(clientId, reason) {
  const clientInfo = clients.get(clientId);
  if (clientInfo) {
    console.log(`Terminating client ${clientId}, reason: ${reason}`);
    
    if (clientInfo.uploadSession) {
      console.log(`Upload session interrupted: ${clientInfo.uploadSession.filename}`);
    }
    
    try {
      clientInfo.ws.send(JSON.stringify({ 
        type: 'connection_terminated', 
        data: { 
          reason,
          message: '连接已终止'
        } 
      }));
    } catch (error) {
      console.error('Error sending termination message:', error);
    }
    
    clientInfo.ws.terminate();
    clients.delete(clientId);
  }
}

function sendWebSocketMessage(userId, type, data) {
  const message = JSON.stringify({ type, data });
  for (const [clientId, clientInfo] of clients.entries()) {
    if (clientInfo.ws.readyState === WebSocket.OPEN) {
      clientInfo.ws.send(message);
    }
  }
}

setInterval(() => {
  const now = Date.now();
  clients.forEach((clientInfo, clientId) => {
    if (clientInfo.ws.readyState !== WebSocket.OPEN) {
      console.log(`Cleaning up closed connection: ${clientId}`);
      clients.delete(clientId);
      return;
    }
    
    const timeSinceLastPong = now - clientInfo.lastPongTime;
    if (timeSinceLastPong > WS_CONFIG.heartbeatTimeout * 2) {
      console.log(`Client ${clientId} unresponsive, terminating...`);
      terminateClient(clientId, 'unresponsive');
    }
  });
}, 60000);

module.exports = {
  initWebSocketServer,
  clients,
  sendWebSocketMessage
};