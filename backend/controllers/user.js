const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

const users = new Map();
const refreshTokens = new Map();
const emailCodes = new Map();

const storageDir = path.join(__dirname, '..', 'storage');
const usersFile = path.join(storageDir, 'users.json');
const emailCodeFile = path.join(storageDir, 'emailCodes.json');

const EMAIL_CODE_EXPIRE_MS = 10 * 60 * 1000;
const EMAIL_CODE_SEND_COOLDOWN_MS = 60 * 1000;

const JWT_SECRET = 'your_secret_key_here';
const JWT_EXPIRES_IN = '1h';
const REFRESH_TOKEN_EXPIRE_DAYS = 7;

const mockUser = {
  id: 'user_1',
  username: 'test@example.com',
  password: '123456',
  nickname: '测试用户',
  avatar: '',
  email: 'test@example.com',
  spaceTotal: 5368709120,
  spaceUsed: 1073741824
};

function ensureStorageFiles() {
  if (!fs.existsSync(storageDir)) {
    fs.mkdirSync(storageDir, { recursive: true });
  }
  if (!fs.existsSync(usersFile)) {
    fs.writeFileSync(usersFile, JSON.stringify([mockUser], null, 2));
  }
  if (!fs.existsSync(emailCodeFile)) {
    fs.writeFileSync(emailCodeFile, JSON.stringify([], null, 2));
  }
}

function loadUsers() {
  ensureStorageFiles();
  try {
    const raw = fs.readFileSync(usersFile, 'utf8');
    const list = JSON.parse(raw);
    users.clear();
    list.forEach((item) => {
      if (item && item.username) {
        users.set(String(item.username).toLowerCase(), item);
      }
    });
    if (users.size === 0) {
      users.set(mockUser.username.toLowerCase(), mockUser);
      saveUsers();
    }
  } catch (error) {
    users.clear();
    users.set(mockUser.username.toLowerCase(), mockUser);
    saveUsers();
  }
}

function saveUsers() {
  ensureStorageFiles();
  const list = Array.from(users.values());
  fs.writeFileSync(usersFile, JSON.stringify(list, null, 2));
}

function loadEmailCodes() {
  ensureStorageFiles();
  try {
    const raw = fs.readFileSync(emailCodeFile, 'utf8');
    const list = JSON.parse(raw);
    emailCodes.clear();
    const now = Date.now();
    let changed = false;
    list.forEach((item) => {
      if (!item?.email || !item?.code || !item?.expireAt) return;
      if (item.expireAt > now) {
        emailCodes.set(String(item.email).toLowerCase(), item);
      } else {
        changed = true;
      }
    });
    if (changed) {
      saveEmailCodes();
    }
  } catch (error) {
    emailCodes.clear();
  }
}

function saveEmailCodes() {
  ensureStorageFiles();
  const list = Array.from(emailCodes.values());
  fs.writeFileSync(emailCodeFile, JSON.stringify(list, null, 2));
}

function cleanupExpiredEmailCodes() {
  const now = Date.now();
  let changed = false;
  for (const [email, item] of emailCodes.entries()) {
    if (!item?.expireAt || item.expireAt <= now) {
      emailCodes.delete(email);
      changed = true;
    }
  }
  if (changed) {
    saveEmailCodes();
  }
}

function getUserByEmail(email) {
  return users.get(String(email || '').toLowerCase());
}

function setUser(user) {
  users.set(String(user.username).toLowerCase(), user);
  saveUsers();
}

function getSmtpTransporter() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const secure = String(process.env.SMTP_SECURE || 'true') === 'true';

  if (!host || !port || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass }
  });
}

loadUsers();
loadEmailCodes();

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

const generateToken = (user) => {
  return jwt.sign({ userId: user.id, username: user.username }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
};

const generateRefreshToken = (user) => {
  const refreshToken = uuidv4();
  refreshTokens.set(refreshToken, {
    userId: user.id,
    username: user.username,
    expiresAt: Date.now() + REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60 * 1000
  });
  return refreshToken;
};

exports.sendEmailCode = async (req, res) => {
  try {
    cleanupExpiredEmailCodes();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const type = Number(req.body?.type ?? 0);

    if (!email) {
      return res.json({ code: 5000, msg: '邮箱不能为空' });
    }
    const emailReg = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailReg.test(email)) {
      return res.json({ code: 5000, msg: '邮箱格式不正确' });
    }

    const existedUser = getUserByEmail(email);
    if (type === 0 && existedUser) {
      return res.json({ code: 5000, msg: '该邮箱已注册' });
    }
    if (type === 1 && !existedUser) {
      return res.json({ code: 5000, msg: '该邮箱未注册' });
    }

    const now = Date.now();
    const current = emailCodes.get(email);
    if (current && current.lastSentAt && now - current.lastSentAt < EMAIL_CODE_SEND_COOLDOWN_MS) {
      return res.json({ code: 5000, msg: '发送过于频繁，请稍后再试' });
    }

    const transporter = getSmtpTransporter();
    if (!transporter) {
      return res.json({ code: 5000, msg: '邮件服务未配置，请联系管理员配置 SMTP' });
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expireAt = now + EMAIL_CODE_EXPIRE_MS;

    const from = process.env.SMTP_FROM || process.env.SMTP_USER;
    await transporter.sendMail({
      from,
      to: email,
      subject: '云加网盘邮箱验证码',
      text: `您的验证码是 ${code}，10 分钟内有效。`,
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1f2937;line-height:1.6;">
        <p>您好，</p>
        <p>您的验证码是：<b style="font-size:20px;letter-spacing:2px;">${code}</b></p>
        <p>该验证码 10 分钟内有效，请勿泄露给他人。</p>
      </div>`
    });

    emailCodes.set(email, {
      email,
      code,
      type,
      expireAt,
      lastSentAt: now
    });
    saveEmailCodes();

    return res.json({
      code: 2000,
      data: { email, expireAt },
      msg: '验证码发送成功'
    });
  } catch (error) {
    return res.json({
      code: 5000,
      msg: `验证码发送失败: ${error.message}`
    });
  }
};

exports.register = (req, res) => {
  cleanupExpiredEmailCodes();

  const email = String(req.body?.email || req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '').trim();
  const nickname = String(req.body?.nickname || email.split('@')[0] || '').trim();
  const emailCode = String(req.body?.emailCode || req.body?.code || '').trim();

  if (!email || !password || !emailCode) {
    return res.json({ code: 5000, msg: '邮箱、密码、邮箱验证码不能为空' });
  }

  if (getUserByEmail(email)) {
    return res.json({ code: 5000, msg: '用户已存在' });
  }

  const codeInfo = emailCodes.get(email);
  if (!codeInfo || codeInfo.expireAt <= Date.now()) {
    return res.json({ code: 5000, msg: '邮箱验证码已过期，请重新获取' });
  }

  if (codeInfo.code !== emailCode) {
    return res.json({ code: 5000, msg: '邮箱验证码错误' });
  }

  const newUser = {
    id: `user_${Date.now()}`,
    username: email,
    password,
    nickname,
    avatar: '',
    email,
    spaceTotal: 5368709120,
    spaceUsed: 0
  };

  setUser(newUser);
  emailCodes.delete(email);
  saveEmailCodes();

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

exports.login = (req, res) => {
  const { username, password } = req.body;
  const user = getUserByEmail(username);

  if (!user || user.password !== password) {
    return res.json({ code: 5000, msg: '用户名或密码错误' });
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

exports.getUseSpace = (req, res) => {
  res.json({
    code: 2000,
    data: {
      spaceTotal: mockUser.spaceTotal,
      spaceUsed: mockUser.spaceUsed
    },
    msg: '获取成功'
  });
};

exports.resetPwd = (req, res) => {
  cleanupExpiredEmailCodes();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const code = String(req.body?.emailCode || req.body?.code || '').trim();
  const newPassword = String(req.body?.newPassword || req.body?.password || '').trim();

  const user = getUserByEmail(email);
  if (!user) {
    return res.json({ code: 5000, msg: '用户不存在' });
  }

  const codeInfo = emailCodes.get(email);
  if (!codeInfo || codeInfo.expireAt <= Date.now()) {
    return res.json({ code: 5000, msg: '邮箱验证码已过期，请重新获取' });
  }

  if (codeInfo.code !== code) {
    return res.json({ code: 5000, msg: '邮箱验证码错误' });
  }

  user.password = newPassword;
  setUser(user);
  emailCodes.delete(email);
  saveEmailCodes();

  res.json({ code: 2000, msg: '密码重置成功' });
};

exports.updateUserAvatar = (req, res) => {
  const { userId } = req.body;
  const user = findUserById(userId);

  if (!user) {
    return res.json({ code: 5000, msg: '用户不存在' });
  }
  if (!req.file) {
    return res.json({ code: 5000, msg: '请上传头像文件' });
  }

  const ext = path.extname(req.file.originalname || '').toLowerCase() || '.png';
  const oldFiles = fs.readdirSync(avatarsDir).filter((name) => name.startsWith(`${user.id}.`));
  oldFiles.forEach((name) => {
    const fullPath = path.join(avatarsDir, name);
    try {
      fs.unlinkSync(fullPath);
    } catch (error) {
      // ignore
    }
  });

  const avatarPath = path.join(avatarsDir, `${user.id}${ext}`);
  fs.writeFileSync(avatarPath, req.file.buffer);

  user.avatar = '';
  user.avatarFile = avatarPath;
  setUser(user);

  res.json({
    code: 2000,
    data: {
      avatar: user.avatar
    },
    msg: '头像修改成功'
  });
};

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
    setUser(user);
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

exports.updatePassword = (req, res) => {
  const { oldPassword, newPassword } = req.body;
  if (mockUser.password !== oldPassword) {
    return res.json({ code: 5000, msg: '旧密码错误' });
  }

  mockUser.password = newPassword;
  setUser(mockUser);

  res.json({ code: 2000, msg: '密码修改成功' });
};

exports.logout = (req, res) => {
  const { refreshToken } = req.body;
  if (refreshToken) {
    refreshTokens.delete(refreshToken);
  }

  res.json({ code: 2000, msg: '登出成功' });
};

exports.refreshToken = (req, res) => {
  const { refreshToken } = req.body;

  if (!refreshToken || !refreshTokens.has(refreshToken)) {
    return res.json({ code: 5000, msg: '无效的refreshToken' });
  }

  const tokenData = refreshTokens.get(refreshToken);
  if (Date.now() > tokenData.expiresAt) {
    refreshTokens.delete(refreshToken);
    return res.json({ code: 5000, msg: 'refreshToken已过期' });
  }

  let user = null;
  for (let [, value] of users.entries()) {
    if (value.id === tokenData.userId) {
      user = value;
      break;
    }
  }

  if (!user) {
    return res.json({ code: 5000, msg: '用户不存在' });
  }

  const newToken = generateToken(user);
  const newRefreshToken = generateRefreshToken(user);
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
