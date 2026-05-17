const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { analyticsPool } = require('./db');

const SALT_ROUNDS = 12;

async function verifyPassword(plainPassword, hashedPassword) {
  if (!hashedPassword) return false;

  if (/^\$2[aby]\$\d{2}\$/.test(hashedPassword)) {
    return bcrypt.compare(plainPassword, hashedPassword);
  }

  const hashAlgorithm = (process.env.PASSWORD_HASH_ALGORITHM || 'bcrypt').toLowerCase();

  if (hashAlgorithm === 'bcrypt') {
    return bcrypt.compare(plainPassword, hashedPassword);
  }

  if (hashAlgorithm === 'plain') {
    const passwordBuffer = Buffer.from(plainPassword);
    const hashBuffer = Buffer.from(hashedPassword);
    return passwordBuffer.length === hashBuffer.length && crypto.timingSafeEqual(passwordBuffer, hashBuffer);
  }

  if (hashAlgorithm === 'sha256' || hashAlgorithm === 'sha512') {
    const digest = crypto.createHash(hashAlgorithm).update(plainPassword).digest('hex');
    const digestBuffer = Buffer.from(digest);
    const hashBuffer = Buffer.from(hashedPassword);
    return digestBuffer.length === hashBuffer.length && crypto.timingSafeEqual(digestBuffer, hashBuffer);
  }

  throw new Error(`Unsupported PASSWORD_HASH_ALGORITHM: ${hashAlgorithm}`);
}

async function getUserByEmail(email) {
  const query = `
    SELECT user_id, email, password_hash, is_active, business_id, role
    FROM users
    WHERE LOWER(email) = LOWER($1)
    LIMIT 1
  `;
  const result = await analyticsPool.query(query, [email]);
  return result.rows[0] || null;
}

async function createSession(user) {
  return {
    userId: user.user_id,
    businessId: user.business_id,
    email: user.email,
    role: user.role,
  };
}

module.exports = {
  verifyPassword,
  getUserByEmail,
  createSession,
  SALT_ROUNDS,
};
