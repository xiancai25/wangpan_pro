const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const requiredEnv = ['MYSQL_HOST', 'MYSQL_PORT', 'MYSQL_USER', 'MYSQL_PASSWORD', 'MYSQL_DATABASE'];

function ensureMySQLEnv() {
  const missing = requiredEnv.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`MySQL 配置缺失: ${missing.join(', ')}`);
  }
}

let pool;
let bootstrapDone = false;

async function ensureDatabaseExists() {
  if (bootstrapDone) {
    return;
  }
  ensureMySQLEnv();
  const adminPool = mysql.createPool({
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    waitForConnections: true,
    connectionLimit: 2,
    queueLimit: 0,
    timezone: 'Z'
  });

  try {
    await adminPool.query(`CREATE DATABASE IF NOT EXISTS \`${process.env.MYSQL_DATABASE}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci`);
    bootstrapDone = true;
  } finally {
    await adminPool.end();
  }
}

async function getPool() {
  if (!pool) {
    await ensureDatabaseExists();
    pool = mysql.createPool({
      host: process.env.MYSQL_HOST,
      port: Number(process.env.MYSQL_PORT || 3306),
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      database: process.env.MYSQL_DATABASE,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      timezone: 'Z'
    });
  }
  return pool;
}

async function query(sql, params = []) {
  const conn = await getPool();
  const [rows] = await conn.execute(sql, params);
  return rows;
}

async function initMySQLSchema() {
  await query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGINT PRIMARY KEY AUTO_INCREMENT,
      user_id VARCHAR(64) NOT NULL UNIQUE,
      email VARCHAR(190) NOT NULL UNIQUE,
      password VARCHAR(255) NOT NULL,
      nickname VARCHAR(100) NOT NULL,
      avatar VARCHAR(255) NOT NULL DEFAULT '',
      avatar_file VARCHAR(500) DEFAULT NULL,
      space_total BIGINT NOT NULL DEFAULT 5368709120,
      space_used BIGINT NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS email_codes (
      id BIGINT PRIMARY KEY AUTO_INCREMENT,
      email VARCHAR(190) NOT NULL,
      code_type TINYINT NOT NULL,
      code VARCHAR(10) NOT NULL,
      expire_at DATETIME NOT NULL,
      last_sent_at DATETIME NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_email_type (email, code_type),
      INDEX idx_expire_at (expire_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  const defaultEmail = 'test@example.com';
  const rows = await query('SELECT id FROM users WHERE email = ? LIMIT 1', [defaultEmail]);
  if (rows.length === 0) {
    await query(
      `INSERT INTO users (user_id, email, password, nickname, avatar, space_total, space_used)
       VALUES (?, ?, ?, ?, '', ?, ?)`,
      ['user_1', defaultEmail, '123456', '测试用户', 5368709120, 1073741824]
    );
  }
}

module.exports = {
  query,
  initMySQLSchema,
  getPool
};
