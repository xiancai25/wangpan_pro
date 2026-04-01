const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

// 模拟用户数据库
const users = new Map();
const refreshTokens = new Map();

// JWT配置
const JWT_SECRET = 'your_secret_key_here';
const JWT_EXPIRES_IN = '1h';
const REFRESH_TOKEN_EXPIRES_IN = '7d';

// 模拟用户数据
const mockUser = {
  id: 'user_1',
  username: 'test@example.com',
  password: '123456',
  nickname: '测试用户',
  avatar: '',
  email: 'test@example.com',
  spaceTotal: 5368709120, // 5GB
  spaceUsed: 1073741824  // 1GB
};
users.set(mockUser.username, mockUser);

const avatarsDir = path.join(__dirname, '..', 'uploads', 'avatars');
if (!fs.existsSync(avatarsDir)) {
  fs.mkdirSync(avatarsDir, { recursive: true });
}

const findAvatarFileByUserId = (userId) => {
  if (!userId) return null;
  const prefix = `${userId}.`;
  const files = fs
    .readdirSync(avatarsDir)
    .filter((name) => name.startsWith(prefix))
    .map((name) => ({
      name,
      fullPath: path.join(avatarsDir, name),
      mtime: fs.statSync(path.join(avatarsDir, name)).mtimeMs
    }))
    .sort((a, b) => b.mtime - a.mtime);

  return files.length > 0 ? files[0].fullPath : null;
};

const findUserById = (userId) => {
  for (const user of users.values()) {
    if (user.id === userId) return user;
  }
  return null;
};

const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO8G9H8AAAAASUVORK5CYII=',
  'base64'
);

const randomCode = (len = 4) => {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let text = '';
  for (let i = 0; i < len; i += 1) {
    text += chars[Math.floor(Math.random() * chars.length)];
  }
  return text;
};

const escapeXml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

// 获取验证码图片（SVG）
exports.checkCode = (req, res) => {
  const code = randomCode(4);
  const width = 120;
  const height = 40;
  const bg = `hsl(${Math.floor(Math.random() * 360)}, 70%, 96%)`;
  const color = `hsl(${Math.floor(Math.random() * 360)}, 70%, 35%)`;

  const noise = Array.from({ length: 5 })
    .map(() => {
      const x1 = Math.floor(Math.random() * width);
      const y1 = Math.floor(Math.random() * height);
      const x2 = Math.floor(Math.random() * width);
      const y2 = Math.floor(Math.random() * height);
      const stroke = `hsl(${Math.floor(Math.random() * 360)}, 80%, 70%)`;
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="1" />`;
    })
    .join('');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="${bg}" rx="6" ry="6" />
  ${noise}
  <text x="50%" y="55%" text-anchor="middle" dominant-baseline="middle"
    font-family="Arial, sans-serif" font-size="24" font-weight="700" letter-spacing="6" fill="${color}">${escapeXml(code)}</text>
</svg>`;

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  return res.status(200).send(svg);
};

// 生成JWT
const generateToken = (user) => {
  return jwt.sign({ userId: user.id, username: user.username }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
};

// 生成Refresh Token
const generateRefreshToken = (user) => {
  const refreshToken = uuidv4();
  refreshTokens.set(refreshToken, {
    userId: user.id,
    username: user.username,
    expiresAt: Date.now() + REFRESH_TOKEN_EXPIRES_IN * 24 * 60 * 60 * 1000
  });
  return refreshToken;
};

// 发送邮箱验证码
exports.sendEmailCode = (req, res) => {
  const { email } = req.body;
  // 模拟发送验证码
  res.json({
    code: 2000,
    data: {
      email,
      code: '123456' // 模拟验证码
    },
    msg: '验证码发送成功'
  });
};

// 注册
exports.register = (req, res) => {
  const { username, password, email, code } = req.body;
  
  if (users.has(username)) {
    return res.json({
      code: 5000,
      msg: '用户已存在'
    });
  }
  
  const newUser = {
    id: `user_${Date.now()}`,
    username,
    password,
    nickname: username.split('@')[0],
    avatar: '',
    email,
    spaceTotal: 5368709120, // 5GB
    spaceUsed: 0
  };
  
  users.set(username, newUser);
  
  res.json({
    code: 2000,
    data: {
      userId: newUser.id,
      username: newUser.username,
      nickname: newUser.nickname,
      avatar: newUser.avatar
    },
    msg: '注册成功'
  });
};

// 登录
exports.login = (req, res) => {
  const { username, password } = req.body;
  const user = users.get(username);
  
  if (!user || user.password !== password) {
    return res.json({
      code: 5000,
      msg: '用户名或密码错误'
    });
  }
  
  const token = generateToken(user);
  const refreshToken = generateRefreshToken(user);
  
  res.json({
    code: 2000,
    data: {
      userId: user.id,
      username: user.username,
      nickname: user.nickname,
      avatar: user.avatar,
      token,
      refreshToken
    },
    msg: '登录成功'
  });
};

// 获取用户网盘空间
exports.getUseSpace = (req, res) => {
  // 这里应该从请求头获取token并验证，然后获取对应的用户信息
  // 为了简化，我们直接返回模拟用户的空间信息
  res.json({
    code: 2000,
    data: {
      spaceTotal: mockUser.spaceTotal,
      spaceUsed: mockUser.spaceUsed
    },
    msg: '获取成功'
  });
};

// 找回密码
exports.resetPwd = (req, res) => {
  const { email, code, newPassword } = req.body;
  
  // 查找用户
  let user = null;
  for (let [key, value] of users.entries()) {
    if (value.email === email) {
      user = value;
      break;
    }
  }
  
  if (!user) {
    return res.json({
      code: 5000,
      msg: '用户不存在'
    });
  }
  
  // 更新密码
  user.password = newPassword;
  users.set(user.username, user);
  
  res.json({
    code: 2000,
    msg: '密码重置成功'
  });
};

// 修改头像
exports.updateUserAvatar = (req, res) => {
  const { userId } = req.body;
  const user = findUserById(userId);
  
  if (!user) {
    return res.json({
      code: 5000,
      msg: '用户不存在'
    });
  }

  if (!req.file) {
    return res.json({
      code: 5000,
      msg: '请上传头像文件'
    });
  }

  const ext = path.extname(req.file.originalname || '').toLowerCase() || '.png';

  // 保持每个用户仅保留一个头像文件，避免历史文件干扰读取。
  const oldFiles = fs.readdirSync(avatarsDir).filter((name) => name.startsWith(`${user.id}.`));
  oldFiles.forEach((name) => {
    const fullPath = path.join(avatarsDir, name);
    try {
      fs.unlinkSync(fullPath);
    } catch (error) {
      // 忽略删除失败，不影响新头像保存。
    }
  });

  const avatarPath = path.join(avatarsDir, `${user.id}${ext}`);
  fs.writeFileSync(avatarPath, req.file.buffer);
  
  // 更新头像
  user.avatar = '';
  user.avatarFile = avatarPath;
  users.set(user.username, user);
  
  res.json({
    code: 2000,
    data: {
      avatar: user.avatar
    },
    msg: '头像修改成功'
  });
};

// 获取头像
exports.getAvatar = (req, res) => {
  const { userId } = req.params;
  const user = findUserById(userId);
  const avatarPathFromStore = user && user.avatarFile && fs.existsSync(user.avatarFile) ? user.avatarFile : null;
  const avatarPath = avatarPathFromStore || findAvatarFileByUserId(userId);

  if (!avatarPath) {
    res.setHeader('Content-Type', 'image/png');
    return res.status(200).send(onePixelPng);
  }

  if (user && user.avatarFile !== avatarPath) {
    user.avatarFile = avatarPath;
    users.set(user.username, user);
  }

  const ext = path.extname(avatarPath).toLowerCase();
  const mimeMap = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
    '.webp': 'image/webp'
  };
  res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
  fs.createReadStream(avatarPath).pipe(res);
};

// 修改密码
exports.updatePassword = (req, res) => {
  const { oldPassword, newPassword } = req.body;
  
  // 这里应该从请求头获取token并验证，然后获取对应的用户信息
  // 为了简化，我们直接使用模拟用户
  if (mockUser.password !== oldPassword) {
    return res.json({
      code: 5000,
      msg: '旧密码错误'
    });
  }
  
  // 更新密码
  mockUser.password = newPassword;
  users.set(mockUser.username, mockUser);
  
  res.json({
    code: 2000,
    msg: '密码修改成功'
  });
};

// 登出
exports.logout = (req, res) => {
  const { refreshToken } = req.body;
  
  // 移除refreshToken
  if (refreshToken) {
    refreshTokens.delete(refreshToken);
  }
  
  res.json({
    code: 2000,
    msg: '登出成功'
  });
};

// 刷新Token
exports.refreshToken = (req, res) => {
  const { refreshToken } = req.body;
  
  if (!refreshToken || !refreshTokens.has(refreshToken)) {
    return res.json({
      code: 5000,
      msg: '无效的refreshToken'
    });
  }
  
  const tokenData = refreshTokens.get(refreshToken);
  
  // 检查refreshToken是否过期
  if (Date.now() > tokenData.expiresAt) {
    refreshTokens.delete(refreshToken);
    return res.json({
      code: 5000,
      msg: 'refreshToken已过期'
    });
  }
  
  // 查找用户
  let user = null;
  for (let [key, value] of users.entries()) {
    if (value.id === tokenData.userId) {
      user = value;
      break;
    }
  }
  
  if (!user) {
    return res.json({
      code: 5000,
      msg: '用户不存在'
    });
  }
  
  // 生成新的tokens
  const newToken = generateToken(user);
  const newRefreshToken = generateRefreshToken(user);
  
  // 移除旧的refreshToken
  refreshTokens.delete(refreshToken);
  
  res.json({
    code: 2000,
    data: {
      token: newToken,
      refreshToken: newRefreshToken
    },
    msg: 'Token刷新成功'
  });
};