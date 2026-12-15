const express = require('express');
const { query, withTx } = require('../db');
const { bad, auth, wrap } = require('../auth');

const router = express.Router();

router.get('/', auth('Admin'), wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT p.payment_id, p.order_id, p.amount, p.transaction_id, p.payment_status, p.paid_at, p.verified_at,
            pm.method_name, u.full_name AS client_name, cp.company_name
     FROM payment p JOIN payment_method pm ON pm.method_id = p.method_id
     JOIN service_order o ON o.order_id = p.order_id
     JOIN client_profile cp ON cp.client_id = o.client_id
     JOIN user_account u ON u.user_id = cp.user_id
     ORDER BY (p.payment_status = 'Pending') DESC, p.payment_id DESC`);
  res.json({ payments: rows });
}));

// Admin verifies or rejects a payment. Verifying confirms the order.
router.post('/', auth('Admin'), wrap(async (req, res) => {
  const u = req.user;
  const { payment_id, approve } = req.body || {};
  await withTx(u.id, async (c) => {
    const p = await c.query(
      `SELECT p.*, pm.method_name FROM payment p JOIN payment_method pm ON pm.method_id = p.method_id
       WHERE p.payment_id = $1 FOR UPDATE`, [payment_id]);
    const pay = p.rows[0];
    if (!pay) bad('Payment not found', 404);
    if (pay.payment_status !== 'Pending') bad('This payment was already reviewed');
    const adm = await c.query('SELECT admin_id FROM admin_profile WHERE user_id = $1', [u.id]);
    const cl = await c.query(
      `SELECT cp.user_id FROM service_order o JOIN client_profile cp ON cp.client_id = o.client_id WHERE o.order_id = $1`, [pay.order_id]);

    if (approve) {
      await c.query(`UPDATE payment SET payment_status='Verified', verified_by=$1, verified_at=now() WHERE payment_id=$2`,
        [adm.rows[0].admin_id, payment_id]);
      await c.query("SELECT set_config('app.remark', $1, true)", [`${pay.method_name} TrxID verified`]);
      await c.query(`UPDATE service_order SET status='Confirmed' WHERE order_id=$1 AND status='Pending'`, [pay.order_id]);
    } else {
      await c.query(`UPDATE payment SET payment_status='Failed', verified_by=$1, verified_at=now() WHERE payment_id=$2`,
        [adm.rows[0].admin_id, payment_id]);
      await c.query('INSERT INTO notification(user_id, message) VALUES ($1,$2)',
        [cl.rows[0].user_id, `Your payment for Order #${pay.order_id} could not be verified. Please submit the correct transaction ID.`]);
    }
  });
  res.json({ ok: true });
}));

module.exports = router;
