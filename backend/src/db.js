const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// snake_case -> camelCase for API responses
function toCamel(row) {
  if (row === null || typeof row !== 'object' || Array.isArray(row)) return row;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    const camelKey = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    out[camelKey] = v;
  }
  return out;
}

async function query(text, params) {
  const res = await pool.query(text, params);
  return { ...res, rows: res.rows.map(toCamel) };
}

module.exports = { pool, query, toCamel };
