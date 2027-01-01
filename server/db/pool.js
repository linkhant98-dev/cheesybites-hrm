const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL || '';
const needsSsl =
  process.env.PGSSLMODE === 'require' ||
  process.env.VERCEL === '1' ||
  /neon\.tech|supabase\.co|vercel-storage\.com|render\.com/i.test(connectionString);

const pool = new Pool({
  connectionString,
  max: process.env.VERCEL === '1' ? 5 : 15,
  idleTimeoutMillis: 30000,
  ssl: needsSsl ? { rejectUnauthorized: false } : false,
});

pool.on('error', (err) => {
  console.error('[PostgreSQL Pool Error]', err.message);
});

module.exports = { pool };
