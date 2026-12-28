require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('./pool');

async function migrate() {
  const sqlPath = path.resolve(__dirname, '../../../database/cheesy_bites_payroll_postgres.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  console.log('Applying PostgreSQL schema & seed from:', sqlPath);
  await pool.query(sql);
  console.log('Migration complete.');
  await pool.end();
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
