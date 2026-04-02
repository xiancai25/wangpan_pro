const fs = require('fs');
const path = require('path');
const { initMySQLSchema, query } = require('../db/mysql');

const storageDir = path.join(__dirname, '..', 'storage');

function readJson(fileName, fallback = []) {
  const filePath = path.join(storageDir, fileName);
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    return fallback;
  }
}

function toDateTime(dateLike) {
  const d = new Date(dateLike || Date.now());
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
}

async function migrateUsers() {
  const users = readJson('users.json', []);
  for (const user of users) {
    const email = String(user.email || user.username || '').toLowerCase();
    if (!email) continue;
    const userId = String(user.id || `user_${Date.now()}`);
    await query(
      `INSERT INTO users (user_id, email, password, nickname, avatar, avatar_file, space_total, space_used, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         password = VALUES(password),
         nickname = VALUES(nickname),
         avatar = VALUES(avatar),
         avatar_file = VALUES(avatar_file),
         space_total = VALUES(space_total),
         space_used = VALUES(space_used),
         updated_at = VALUES(updated_at)`,
      [
        userId,
        email,
        String(user.password || ''),
        String(user.nickname || email.split('@')[0] || '用户'),
        String(user.avatar || ''),
        user.avatarFile ? String(user.avatarFile) : null,
        Number(user.spaceTotal || 5368709120),
        Number(user.spaceUsed || 0),
        toDateTime(user.createTime),
        toDateTime(user.updateTime)
      ]
    );
  }
  console.log(`users migrated: ${users.length}`);
}

async function migrateFolders() {
  const folders = readJson('folders.json', []);
  await query(
    `CREATE TABLE IF NOT EXISTS folders (
      id BIGINT PRIMARY KEY AUTO_INCREMENT,
      folder_id VARCHAR(64) NOT NULL UNIQUE,
      user_id VARCHAR(64) NOT NULL,
      name VARCHAR(255) NOT NULL,
      parent_id VARCHAR(64) NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_user_parent (user_id, parent_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  );

  for (const folder of folders) {
    await query(
      `INSERT INTO folders (folder_id, user_id, name, parent_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         user_id = VALUES(user_id),
         name = VALUES(name),
         parent_id = VALUES(parent_id),
         updated_at = VALUES(updated_at)`,
      [
        String(folder.id),
        String(folder.userId || 'user_1'),
        String(folder.name || '未命名文件夹'),
        String(folder.parentId || 'folder_0'),
        toDateTime(folder.createTime),
        toDateTime(folder.updateTime)
      ]
    );
  }
  console.log(`folders migrated: ${folders.length}`);
}

async function migrateFiles() {
  const files = readJson('files.json', []);
  await query(
    `CREATE TABLE IF NOT EXISTS files (
      id BIGINT PRIMARY KEY AUTO_INCREMENT,
      file_id VARCHAR(64) NOT NULL UNIQUE,
      user_id VARCHAR(64) NOT NULL,
      name VARCHAR(255) NOT NULL,
      size BIGINT NOT NULL DEFAULT 0,
      file_type VARCHAR(50) DEFAULT 'other',
      parent_id VARCHAR(64) NOT NULL,
      url VARCHAR(500) DEFAULT '',
      status TINYINT NOT NULL DEFAULT 2,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_user_parent (user_id, parent_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  );

  for (const file of files) {
    await query(
      `INSERT INTO files (file_id, user_id, name, size, file_type, parent_id, url, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         user_id = VALUES(user_id),
         name = VALUES(name),
         size = VALUES(size),
         file_type = VALUES(file_type),
         parent_id = VALUES(parent_id),
         url = VALUES(url),
         status = VALUES(status),
         updated_at = VALUES(updated_at)`,
      [
        String(file.id),
        String(file.userId || 'user_1'),
        String(file.name || '未命名文件'),
        Number(file.size || 0),
        String(file.type || 'other'),
        String(file.parentId || 'folder_0'),
        String(file.url || ''),
        2,
        toDateTime(file.createTime),
        toDateTime(file.updateTime)
      ]
    );
  }
  console.log(`files migrated: ${files.length}`);
}

async function run() {
  await initMySQLSchema();
  await migrateUsers();
  await migrateFolders();
  await migrateFiles();
  console.log('migration done');
  process.exit(0);
}

run().catch((error) => {
  console.error('migration failed:', error.message);
  process.exit(1);
});
