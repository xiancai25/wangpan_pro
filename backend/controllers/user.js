const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const { query } = require('../db/mysql');

const refreshTokens = new Map();

const EMAIL_CODE_EXPIRE_MS = 10 * 60 * 1000;
const EMAIL_CODE_SEND_COOLDOWN_MS = 60 * 1000;

const JWT_SECRET = 'your_secret_key_here';
const JWT_EXPIRES_IN = '1h';
const REFRESH_TOKEN_EXPIRE_DAYS = 7;

const avatarsDir = path.join(__dirname, '..', 'uploads', 'avatars');
if (!fs.existsSync(avatarsDir)) {
  fs.mkdirSync(avatarsDir, { recursive: true });
}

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

const toDateTime = (ts) => {
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
};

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

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function getAuthPayload(req) {
  const authHeader = req.headers?.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7);
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
}

async function getUserByEmail(email) {
  const rows = await query('SELECT * FROM users WHERE email = ? LIMIT 1', [normalizeEmail(email)]);
  return rows[0] || null;
}

async function getUserByUserId(userId) {
  const rows = await query('SELECT * FROM users WHERE user_id = ? LIMIT 1', [String(userId)]);
  return rows[0] || null;
}

function toUserModel(row) {
  if (!row) return null;
  return {
    id: row.user_id,
    username: row.email,
    password: row.password,
    nickname: row.nickname,
    avatar: row.avatar || '',
    avatarFile: row.avatar_file || null,
    email: row.email,
    spaceTotal: Number(row.space_total || 0),
    spaceUsed: Number(row.space_used || 0)
  };
}

async function updateUserByUserId(userId, patch = {}) {
  const fields = [];
  const values = [];

  const map = {
    password: 'password',
    nickname: 'nickname',
    avatar: 'avatar',
    avatarFile: 'avatar_file',
    spaceTotal: 'space_total',
    spaceUsed: 'space_used'
  };

  Object.keys(map).forEach((key) => {
    if (patch[key] !== undefined) {
      fields.push(`${map[key]} = ?`);
      values.push(patch[key]);
    }
  });

  if (fields.length === 0) {
    return;
  }

  values.push(String(userId));
  await query(`UPDATE users SET ${fields.join(', ')} WHERE user_id = ?`, values);
}

async function cleanupExpiredEmailCodes() {
  await query('DELETE FROM email_codes WHERE expire_at <= NOW()');
}

async function getEmailCodeRecord(email, type) {
  const rows = await query('SELECT * FROM email_codes WHERE email = ? AND code_type = ? LIMIT 1', [normalizeEmail(email), Number(type)]);
  return rows[0] || null;
}

function generateToken(user) {
  return jwt.sign({ userId: user.id, username: user.username }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function generateRefreshToken(user) {
  const refreshToken = uuidv4();
  refreshTokens.set(refreshToken, {
    userId: user.id,
    username: user.username,
    expiresAt: Date.now() + REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60 * 1000
  });
  return refreshToken;
}

function findAvatarFileByUserId(userId) {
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
}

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

// 发送邮箱验证码
exports.sendEmailCode = async (req, res) => {
  try {
    await cleanupExpiredEmailCodes();
    const email = normalizeEmail(req.body?.email);
    const type = Number(req.body?.type ?? 0); // 0: 注册 1: 找回密码

    if (!email) {
      return res.json({ code: 5000, msg: '邮箱不能为空' });
    }
    const emailReg = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailReg.test(email)) {
      return res.json({ code: 5000, msg: '邮箱格式不正确' });
    }

    const existedUser = await getUserByEmail(email);
    if (type === 0 && existedUser) {
      return res.json({ code: 5000, msg: '该邮箱已注册' });
    }
    if (type === 1 && !existedUser) {
      return res.json({ code: 5000, msg: '该邮箱未注册' });
    }

    const current = await getEmailCodeRecord(email, type);
    const now = Date.now();
    if (current && current.last_sent_at) {
      const lastSentAt = new Date(current.last_sent_at).getTime();
      if (now - lastSentAt < EMAIL_CODE_SEND_COOLDOWN_MS) {
        return res.json({ code: 5000, msg: '发送过于频繁，请稍后再试' });
      }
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

    await query(
      `INSERT INTO email_codes (email, code_type, code, expire_at, last_sent_at)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE code = VALUES(code), expire_at = VALUES(expire_at), last_sent_at = VALUES(last_sent_at)`,
      [email, type, code, toDateTime(expireAt), toDateTime(now)]
    );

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

// 注册
exports.register = async (req, res) => {
  try {
    await cleanupExpiredEmailCodes();

    const email = normalizeEmail(req.body?.email || req.body?.username);
    const password = String(req.body?.password || '').trim();
    const nickname = String(req.body?.nickname || email.split('@')[0] || '').trim();
    const emailCode = String(req.body?.emailCode || req.body?.code || '').trim();

    if (!email || !password || !emailCode) {
      return res.json({ code: 5000, msg: '邮箱、密码、邮箱验证码不能为空' });
    }

    const existingUser = await getUserByEmail(email);
    if (existingUser) {
      return res.json({ code: 5000, msg: '用户已存在' });
    }

    const codeInfo = await getEmailCodeRecord(email, 0);
    if (!codeInfo || new Date(codeInfo.expire_at).getTime() <= Date.now()) {
      return res.json({ code: 5000, msg: '邮箱验证码已过期，请重新获取' });
    }
    if (codeInfo.code !== emailCode) {
      return res.json({ code: 5000, msg: '邮箱验证码错误' });
    }

    const userId = `user_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    await query(
      `INSERT INTO users (user_id, email, password, nickname, avatar, space_total, space_used)
       VALUES (?, ?, ?, ?, '', ?, ?)`,
      [userId, email, password, nickname, 5368709120, 0]
    );

    await query('DELETE FROM email_codes WHERE email = ? AND code_type = 0', [email]);

    return res.json({
      code: 2000,
      data: {
        userId,
        username: email,
        nickname,
        avatar: ''
      },
      msg: '注册成功'
    });
  } catch (error) {
    return res.json({ code: 5000, msg: `注册失败: ${error.message}` });
  }
};

// 登录
exports.login = async (req, res) => {
  try {
    const username = normalizeEmail(req.body?.username || req.body?.email);
    const password = String(req.body?.password || '');
    const row = await getUserByEmail(username);
    const user = toUserModel(row);

    if (!user || user.password !== password) {
      return res.json({ code: 5000, msg: '用户名或密码错误' });
    }

    const token = generateToken(user);
    const refreshToken = generateRefreshToken(user);

    return res.json({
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
  } catch (error) {
    return res.json({ code: 5000, msg: `登录失败: ${error.message}` });
  }
};

// 获取用户网盘空间
exports.getUseSpace = async (req, res) => {
  try {
    const auth = getAuthPayload(req);
    const userId = auth?.userId || 'user_1';
    const row = await getUserByUserId(userId);
    const user = toUserModel(row);

    if (!user) {
      return res.json({ code: 5000, msg: '用户不存在' });
    }

    return res.json({
      code: 2000,
      data: {
        spaceTotal: user.spaceTotal,
        spaceUsed: user.spaceUsed
      },
      msg: '获取成功'
    });
  } catch (error) {
    return res.json({ code: 5000, msg: `获取空间失败: ${error.message}` });
  }
};

// 找回密码
exports.resetPwd = async (req, res) => {
  try {
    await cleanupExpiredEmailCodes();
    const email = normalizeEmail(req.body?.email);
    const code = String(req.body?.emailCode || req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || req.body?.password || '').trim();

    const row = await getUserByEmail(email);
    const user = toUserModel(row);
    if (!user) {
      return res.json({ code: 5000, msg: '用户不存在' });
    }

    const codeInfo = await getEmailCodeRecord(email, 1);
    if (!codeInfo || new Date(codeInfo.expire_at).getTime() <= Date.now()) {
      return res.json({ code: 5000, msg: '邮箱验证码已过期，请重新获取' });
    }
    if (codeInfo.code !== code) {
      return res.json({ code: 5000, msg: '邮箱验证码错误' });
    }

    await updateUserByUserId(user.id, { password: newPassword });
    await query('DELETE FROM email_codes WHERE email = ? AND code_type = 1', [email]);

    return res.json({ code: 2000, msg: '密码重置成功' });
  } catch (error) {
    return res.json({ code: 5000, msg: `密码重置失败: ${error.message}` });
  }
};

// 修改头像
exports.updateUserAvatar = async (req, res) => {
  try {
    const auth = getAuthPayload(req);
    const bodyUserId = String(req.body?.userId || '');
    const userId = bodyUserId || auth?.userId;

    if (!userId) {
      return res.json({ code: 5000, msg: '用户不存在' });
    }

    const row = await getUserByUserId(userId);
    const user = toUserModel(row);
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

    await updateUserByUserId(user.id, {
      avatar: '',
      avatarFile: avatarPath
    });

    return res.json({
      code: 2000,
      data: {
        avatar: ''
      },
      msg: '头像修改成功'
    });
  } catch (error) {
    return res.json({ code: 5000, msg: `头像修改失败: ${error.message}` });
  }
};

// 获取头像
exports.getAvatar = async (req, res) => {
  try {
    const userId = String(req.params?.userId || '');
    const row = await getUserByUserId(userId);
    const user = toUserModel(row);
    const avatarPathFromStore = user?.avatarFile && fs.existsSync(user.avatarFile) ? user.avatarFile : null;
    const avatarPath = avatarPathFromStore || findAvatarFileByUserId(userId);

    if (!avatarPath) {
      res.setHeader('Content-Type', 'image/png');
      return res.status(200).send(onePixelPng);
    }

    if (user && user.avatarFile !== avatarPath) {
      await updateUserByUserId(user.id, { avatarFile: avatarPath });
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
  } catch (error) {
    res.setHeader('Content-Type', 'image/png');
    return res.status(200).send(onePixelPng);
  }
};

// 修改密码
exports.updatePassword = async (req, res) => {
  try {
    const auth = getAuthPayload(req);
    const userId = auth?.userId || String(req.body?.userId || '');
    const oldPassword = String(req.body?.oldPassword || '');
    const newPassword = String(req.body?.newPassword || '');

    if (!userId) {
      return res.json({ code: 5000, msg: '用户不存在' });
    }

    const row = await getUserByUserId(userId);
    const user = toUserModel(row);
    if (!user) {
      return res.json({ code: 5000, msg: '用户不存在' });
    }

    if (user.password !== oldPassword) {
      return res.json({ code: 5000, msg: '旧密码错误' });
    }

    await updateUserByUserId(user.id, { password: newPassword });
    return res.json({ code: 2000, msg: '密码修改成功' });
  } catch (error) {
    return res.json({ code: 5000, msg: `修改密码失败: ${error.message}` });
  }
};

// 登出
exports.logout = (req, res) => {
  const refreshToken = req.body?.refreshToken;
  if (refreshToken) {
    refreshTokens.delete(refreshToken);
  }
  res.json({ code: 2000, msg: '登出成功' });
};

// 刷新Token
exports.refreshToken = async (req, res) => {
  try {
    const refreshToken = req.body?.refreshToken;
    if (!refreshToken || !refreshTokens.has(refreshToken)) {
      return res.json({ code: 5000, msg: '无效的refreshToken' });
    }

    const tokenData = refreshTokens.get(refreshToken);
    if (Date.now() > tokenData.expiresAt) {
      refreshTokens.delete(refreshToken);
      return res.json({ code: 5000, msg: 'refreshToken已过期' });
    }

    const row = await getUserByUserId(tokenData.userId);
    const user = toUserModel(row);
    if (!user) {
      return res.json({ code: 5000, msg: '用户不存在' });
    }

    const newToken = generateToken(user);
    const newRefreshToken = generateRefreshToken(user);
    refreshTokens.delete(refreshToken);

    return res.json({
      code: 2000,
      data: {
        token: newToken,
        refreshToken: newRefreshToken
      },
      msg: 'Token刷新成功'
    });
  } catch (error) {
    return res.json({ code: 5000, msg: `Token刷新失败: ${error.message}` });
  }
};
