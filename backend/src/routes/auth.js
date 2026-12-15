const express = require('express');
const bcrypt = require('bcryptjs');
const { query, withTx } = require('../db');
const { bad, signToken, readUser, setAuthCookie, wrap, auth } = require('../auth');

const router = express.Router();

router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) bad('Email and password are required');
  const { rows } = await query(
    `SELECT u.*, cp.company_name FROM user_account u
     LEFT JOIN client_profile cp ON cp.user_id = u.user_id WHERE lower(u.email) = lower($1)`, [email]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(password, u.password_hash))) bad('Invalid email or password', 401);
  if (u.status !== 'Active') bad('Your account is suspended', 403);

  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1').toString().split(',')[0].trim();
  const log = await query('INSERT INTO access_log(user_id, ip_address) VALUES ($1,$2) RETURNING log_id', [u.user_id, ip]);

  setAuthCookie(res, signToken({ id: u.user_id, role: u.role, name: u.full_name, company: u.company_name, log: log.rows[0].log_id }));
  res.json({ role: u.role });
}));

router.post('/register', wrap(async (req, res) => {
  const { full_name, email, password, phone, company_name, business_type, address, website_url } = req.body || {};
  if (!full_name || !email || !password) bad('Name, email and password are required');
  if (password.length < 6) bad('Password must be at least 6 characters');

  const hash = await bcrypt.hash(password, 10);
  const user = await withTx(null, async (c) => {
    const u = await c.query(
      `INSERT INTO user_account(full_name,email,password_hash,phone,role) VALUES ($1,$2,$3,$4,'Client') RETURNING user_id`,
      [full_name, email.toLowerCase(), hash, phone || null]);
    await c.query(
      `INSERT INTO client_profile(user_id,company_name,business_type,address,website_url) VALUES ($1,$2,$3,$4,$5)`,
      [u.rows[0].user_id, company_name || null, business_type || null, address || null, website_url || null]);
    const log = await c.query('INSERT INTO access_log(user_id, ip_address) VALUES ($1,$2) RETURNING log_id', [u.rows[0].user_id, '127.0.0.1']);
    return { id: u.rows[0].user_id, log: log.rows[0].log_id };
  });

  setAuthCookie(res, signToken({ id: user.id, role: 'Client', name: full_name, company: company_name, log: user.log }));
  res.status(201).json({ role: 'Client' });
}));

router.post('/logout', wrap(async (req, res) => {
  const u = readUser(req);
  if (u && u.log) await query('UPDATE access_log SET logout_time = now() WHERE log_id = $1', [u.log]);
  res.clearCookie('token', { path: '/' });
  res.json({ ok: true });
}));

// Used by the frontend (server-side pages) to know who is logged in.
router.get('/me', auth(), (req, res) => {
  const { id, role, name, company } = req.user;
  res.json({ user: { id, role, name, company } });
});

module.exports = router;
