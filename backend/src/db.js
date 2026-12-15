const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/odmsms',
});

const query = (text, params) => pool.query(text, params);

// Run fn inside one ACID transaction. The acting user (and an optional remark)
// are exposed to the audit / status-history triggers through session settings.
async function withTx(userId, fn, remark = '') {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.user_id', $1, true), set_config('app.remark', $2, true)",
      [String(userId ?? ''), remark || '']);
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

module.exports = { query, withTx };
