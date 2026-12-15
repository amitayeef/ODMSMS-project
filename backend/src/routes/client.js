const express = require('express');
const { query, withTx } = require('../db');
const { bad, auth, wrap } = require('../auth');

const router = express.Router();

// ---- Reviews (client, only for completed orders) ----
router.post('/reviews', auth('Client'), wrap(async (req, res) => {
  const u = req.user;
  const { order_id, service_id, rating, comment } = req.body || {};
  const r = Number(rating);
  if (!(r >= 1 && r <= 5)) bad('Rating must be between 1 and 5');

  const chk = await query(
    `SELECT cp.client_id FROM service_order o
     JOIN client_profile cp ON cp.client_id = o.client_id
     JOIN order_item oi ON oi.order_id = o.order_id
     JOIN service_package sp ON sp.package_id = oi.package_id
     WHERE o.order_id = $1 AND cp.user_id = $2 AND o.status = 'Completed' AND sp.service_id = $3 LIMIT 1`,
    [order_id, u.id, service_id]);
  if (!chk.rows[0]) bad('You can only review services of your completed orders');

  await query(
    `INSERT INTO review(order_id, client_id, service_id, rating, comment) VALUES ($1,$2,$3,$4,$5)`,
    [order_id, chk.rows[0].client_id, service_id, r, comment || null]);
  res.status(201).json({ ok: true });
}));

// ---- Notifications (any logged-in user) ----
router.get('/notifications', auth(), wrap(async (req, res) => {
  const { rows } = await query(
    'SELECT notification_id, message, is_read, created_at FROM notification WHERE user_id = $1 ORDER BY notification_id DESC LIMIT 50', [req.user.id]);
  res.json({ notifications: rows, unread: rows.filter((n) => !n.is_read).length });
}));

router.post('/notifications', auth(), wrap(async (req, res) => {
  await query('UPDATE notification SET is_read = TRUE WHERE user_id = $1', [req.user.id]);
  res.json({ ok: true });
}));

// ---- Business profile (client) ----
router.get('/profile', auth('Client'), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT ua.full_name, ua.phone, ua.email, cp.company_name, cp.business_type, cp.address, cp.website_url
     FROM user_account ua JOIN client_profile cp ON cp.user_id = ua.user_id WHERE ua.user_id = $1`, [req.user.id]);
  res.json({ profile: rows[0] });
}));

router.put('/profile', auth('Client'), wrap(async (req, res) => {
  const u = req.user;
  const b = req.body || {};
  if (!b.company_name || !b.company_name.trim()) bad('Company / shop name is required');
  await withTx(u.id, async (c) => {
    await c.query(
      `UPDATE client_profile SET company_name=$1, business_type=$2, address=$3, website_url=$4 WHERE user_id=$5`,
      [b.company_name, b.business_type || null, b.address || null, b.website_url || null, u.id]);
    if ((b.full_name && b.full_name.trim()) || b.phone !== undefined)
      await c.query("UPDATE user_account SET full_name = COALESCE(NULLIF($1, ''), full_name), phone = $2 WHERE user_id = $3",
        [b.full_name || '', b.phone || null, u.id]);
  });
  res.json({ ok: true });
}));

module.exports = router;
