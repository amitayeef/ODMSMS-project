const express = require('express');
const { query, withTx } = require('../db');
const { bad, auth, wrap } = require('../auth');
const { savePackages } = require('../packages');

const router = express.Router();
router.use(auth('Admin')); // everything under /api/admin is admin-only

// ---- Dashboard ----
router.get('/stats', wrap(async (req, res) => {
  const [summary, top, monthly] = await Promise.all([
    query('SELECT * FROM v_sales_summary'),
    query('SELECT * FROM v_top_services LIMIT 5'),
    query(`SELECT to_char(month, 'Mon YYYY') AS label, orders_count, order_value FROM v_monthly_orders ORDER BY month DESC LIMIT 6`),
  ]);
  res.json({ summary: summary.rows[0], top: top.rows, monthly: monthly.rows.reverse() });
}));

// ---- Services + packages ----
router.get('/services', wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT s.service_id, s.title, s.description, s.category_id, c.category_name, s.base_price, s.status,
            (SELECT json_agg(json_build_object('package_name', p.package_name, 'price', p.price,
                     'duration_days', p.duration_days, 'features', p.features) ORDER BY p.price)
             FROM service_package p WHERE p.service_id = s.service_id) AS packages
     FROM service s JOIN service_category c ON c.category_id = s.category_id ORDER BY s.service_id DESC`);
  res.json({ services: rows });
}));

router.post('/services', wrap(async (req, res) => {
  const u = req.user;
  const b = req.body || {};
  if (!b.title || !b.title.trim() || !b.category_id) bad('Title and category are required');
  const priced = (b.packages || []).filter((p) => Number(p.price) > 0);
  if (!priced.length) bad('Add at least one package with a price');
  const id = await withTx(u.id, async (c) => {
    const adm = await c.query('SELECT admin_id FROM admin_profile WHERE user_id = $1', [u.id]);
    const minPrice = Math.min(...priced.map((p) => Number(p.price)));
    const r = await c.query(
      `INSERT INTO service(category_id, admin_id, title, description, base_price, status) VALUES ($1,$2,$3,$4,$5,$6) RETURNING service_id`,
      [b.category_id, adm.rows[0].admin_id, b.title, b.description || null, minPrice, b.status || 'Active']);
    await savePackages(c, r.rows[0].service_id, b.packages);
    return r.rows[0].service_id;
  });
  res.status(201).json({ service_id: id });
}));

router.put('/services/:id', wrap(async (req, res) => {
  const u = req.user;
  const b = req.body || {};
  const id = Number(req.params.id);
  if (!b.title || !b.title.trim() || !b.category_id) bad('Title and category are required');
  const valid = (b.packages || []).filter((p) => Number(p.price) > 0);
  if (!valid.length) bad('Add at least one package with a price');
  await withTx(u.id, async (c) => {
    const minPrice = Math.min(...valid.map((p) => Number(p.price)));
    const r = await c.query(
      `UPDATE service SET category_id=$1, title=$2, description=$3, base_price=$4, status=$5 WHERE service_id=$6`,
      [b.category_id, b.title, b.description || null, minPrice, b.status || 'Active', id]);
    if (!r.rowCount) bad('Service not found', 404);
    await savePackages(c, id, b.packages);
  });
  res.json({ ok: true });
}));

// Delete if never ordered, otherwise just deactivate (keeps order history intact).
router.delete('/services/:id', wrap(async (req, res) => {
  const u = req.user;
  const id = Number(req.params.id);
  const used = await query(
    `SELECT 1 FROM order_item oi JOIN service_package sp ON sp.package_id = oi.package_id WHERE sp.service_id = $1 LIMIT 1`, [id]);
  await withTx(u.id, async (c) => {
    if (used.rows[0]) await c.query("UPDATE service SET status='Inactive' WHERE service_id=$1", [id]);
    else await c.query('DELETE FROM service WHERE service_id=$1', [id]);
  });
  res.json({ deactivated: !!used.rows[0] });
}));

// ---- Coupons ----
router.get('/coupons', wrap(async (req, res) => {
  const { rows } = await query('SELECT * FROM coupon ORDER BY coupon_id DESC');
  res.json({ coupons: rows });
}));

router.post('/coupons', wrap(async (req, res) => {
  const b = req.body || {};
  if (!b.code || !b.code.trim() || !b.discount_type || !(Number(b.discount_value) > 0)) bad('Code, type and value are required');
  await withTx(req.user.id, (c) => c.query(
    `INSERT INTO coupon(code, discount_type, discount_value, expiry_date, usage_limit) VALUES ($1,$2,$3,$4,$5)`,
    [b.code.trim().toUpperCase(), b.discount_type, b.discount_value, b.expiry_date || null, b.usage_limit || null]));
  res.status(201).json({ ok: true });
}));

router.patch('/coupons', wrap(async (req, res) => {
  const { coupon_id, is_active } = req.body || {};
  await withTx(req.user.id, (c) => c.query('UPDATE coupon SET is_active = $1 WHERE coupon_id = $2', [!!is_active, coupon_id]));
  res.json({ ok: true });
}));

// ---- Clients ----
router.get('/clients', wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT u.user_id, u.full_name, u.email, u.phone, u.status, u.created_at, cp.company_name, cp.business_type,
            (SELECT COUNT(*) FROM service_order o WHERE o.client_id = cp.client_id) AS orders_count
     FROM user_account u JOIN client_profile cp ON cp.user_id = u.user_id ORDER BY u.user_id DESC`);
  res.json({ clients: rows });
}));

router.patch('/clients', wrap(async (req, res) => {
  const { user_id, status } = req.body || {};
  await withTx(req.user.id, (c) => c.query(`UPDATE user_account SET status = $1 WHERE user_id = $2 AND role = 'Client'`, [status, user_id]));
  res.json({ ok: true });
}));

// ---- Reviews + audit log ----
router.get('/reviews', wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT r.review_id, r.order_id, r.rating, r.comment, r.created_at, s.title AS service_title,
            u.full_name AS client_name, cp.company_name
     FROM review r JOIN service s ON s.service_id = r.service_id
     JOIN client_profile cp ON cp.client_id = r.client_id
     JOIN user_account u ON u.user_id = cp.user_id ORDER BY r.review_id DESC`);
  res.json({ reviews: rows });
}));

router.get('/audit', wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT a.audit_id, a.action, a.table_name, a.record_id, a.created_at, u.full_name
     FROM audit_log a LEFT JOIN user_account u ON u.user_id = a.user_id ORDER BY a.audit_id DESC LIMIT 100`);
  res.json({ audit: rows });
}));

module.exports = router;
