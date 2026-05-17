const { Pool } = require('pg');

const analyticsPool = new Pool({
  host: process.env.ANALYTICS_DB_HOST,
  port: parseInt(process.env.ANALYTICS_DB_PORT, 10),
  database: process.env.ANALYTICS_DB_NAME,
  user: process.env.ANALYTICS_DB_USER,
  password: process.env.ANALYTICS_DB_PASSWORD,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

const sellerPool = new Pool({
  host: process.env.SELLER_DB_HOST,
  port: parseInt(process.env.SELLER_DB_PORT, 10),
  database: process.env.SELLER_DB_NAME,
  user: process.env.SELLER_DB_USER,
  password: process.env.SELLER_DB_PASSWORD,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

analyticsPool.on('error', (err) => {
  console.error('Analytics DB pool error:', err);
});

sellerPool.on('error', (err) => {
  console.error('Seller DB pool error:', err);
});

module.exports = { analyticsPool, sellerPool };