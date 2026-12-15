const express = require('express');
const { query, withTx } = require('../db');
const { bad, auth, wrap } = require('../auth');
const { ORDER_SQL } = require('../sql');

const router = express.Router();

const FLOW = {
  Pending: ['Confirmed', 'Cancelled'],
  Confirmed: ['In Progress', 'Cancelled'],
  'In Progress': ['Completed', 'Cancelled'],
};

// List orders: admin sees all, client sees own.
router.get('/', auth(), wrap(async (req, res) => {
  const u = req.user;
  const { rows } = u.role === 'Admin'
    ? await query(`${ORDER_SQL} ORDER BY o.order_id DESC`)
    : await query(`${ORDER_SQL} WHERE cp.user_id = $1 ORDER BY o.order_id DESC`, [u.id]);
  res.json({ orders: rows });
}));

// Place an order: order + items + coupon usage + invoice in ONE transaction.
router.post('/', auth('Client'), wrap(async (req, res) => {
  const u = req.user;
  const { items, coupon_code } = req.body || {};
  if (!Array.isArray(items) || !items.length) bad('Select at least one package');

  const orderId = await withTx(u.id, async (c) => {
    const cp = await c.query('SELECT client_id FROM client_profile WHERE user_id = $1', [u.id]);
    if (!cp.rows[0]) bad('Client profile not found');

    let subtotal = 0;
    const lines = [];
    for (const it of items) {
      const qty = Math.max(1, parseInt(it.quantity || 1, 10));
      const p = await c.query(
        `SELECT sp.package_id, sp.price FROM service_package sp JOIN service s ON s.service_id = sp.service_id
         WHERE sp.package_id = $1 AND s.status = 'Active'`, [it.package_id]);
      if (!p.rows[0]) bad('Package not available');
      subtotal += Number(p.rows[0].price) * qty;
      lines.push({ package_id: p.rows[0].package_id, qty, price: p.rows[0].price, notes: it.notes || null });
    }

    let couponId = null, discount = 0;
    if (coupon_code && coupon_code.trim()) {
      // lock the coupon row so the usage limit cannot be exceeded concurrently
      await c.query('SELECT 1 FROM coupon WHERE upper(code) = upper($1) FOR UPDATE', [coupon_code.trim()]);
      const r = await c.query('SELECT * FROM fn_check_coupon($1, $2)', [coupon_code, subtotal]);
      couponId = r.rows[0].coupon_id;
      discount = Number(r.rows[0].discount_amount);
      await c.query('UPDATE coupon SET used_count = used_count + 1 WHERE coupon_id = $1', [couponId]);
    }

    const net = subtotal - discount;
    const o = await c.query(
      `INSERT INTO service_order(client_id, coupon_id, total_amount, discount_amount, status)
       VALUES ($1,$2,$3,$4,'Pending') RETURNING order_id`, [cp.rows[0].client_id, couponId, net, discount]);
    const id = o.rows[0].order_id;
    for (const l of lines) {
      await c.query(
        `INSERT INTO order_item(order_id, package_id, quantity, unit_price, requirement_notes) VALUES ($1,$2,$3,$4,$5)`,
        [id, l.package_id, l.qty, l.price, l.notes]);
    }
    await c.query(
      `INSERT INTO invoice(order_id, invoice_number, tax_amount, total_amount)
       VALUES ($1, 'INV-' || to_char(now(), 'YYYY') || '-' || (1000 + $1), 0, $2)`, [id, net]);
    return id;
  });
  res.status(201).json({ order_id: orderId });
}));

// Admin changes order status. The DB trigger writes history + notifies the client.
router.post('/:id/status', auth('Admin'), wrap(async (req, res) => {
  const u = req.user;
  const { status, remark } = req.body || {};
  const id = Number(req.params.id);
  await withTx(u.id, async (c) => {
    const cur = await c.query('SELECT status FROM service_order WHERE order_id = $1 FOR UPDATE', [id]);
    if (!cur.rows[0]) bad('Order not found', 404);
    if (!(FLOW[cur.rows[0].status] || []).includes(status))
      bad(`Cannot move order from ${cur.rows[0].status} to ${status}`);
    await c.query("SELECT set_config('app.remark', $1, true)", [remark || '']);
    await c.query('UPDATE service_order SET status = $1 WHERE order_id = $2', [status, id]);
  });
  res.json({ ok: true });
}));

// Client submits payment method + transaction id for their own pending order.
router.post('/:id/payment', auth('Client'), wrap(async (req, res) => {
  const u = req.user;
  const { method_id, transaction_id } = req.body || {};
  if (!method_id || !transaction_id || !String(transaction_id).trim()) bad('Select a method and enter the transaction ID');
  const id = Number(req.params.id);

  await withTx(u.id, async (c) => {
    const o = await c.query(
      `SELECT o.order_id, o.status, o.total_amount FROM service_order o
       JOIN client_profile cp ON cp.client_id = o.client_id
       WHERE o.order_id = $1 AND cp.user_id = $2 FOR UPDATE`, [id, u.id]);
    if (!o.rows[0]) bad('Order not found', 404);
    if (o.rows[0].status !== 'Pending') bad('Payment can only be submitted for pending orders');
    const open = await c.query(
      `SELECT 1 FROM payment WHERE order_id = $1 AND payment_status IN ('Pending','Verified')`, [id]);
    if (open.rows[0]) bad('A payment is already submitted for this order');
    await c.query(
      `INSERT INTO payment(order_id, method_id, amount, transaction_id) VALUES ($1,$2,$3,$4)`,
      [id, method_id, o.rows[0].total_amount, String(transaction_id).trim()]);
    const admins = await c.query(`SELECT user_id FROM user_account WHERE role = 'Admin'`);
    for (const a of admins.rows)
      await c.query('INSERT INTO notification(user_id, message) VALUES ($1,$2)',
        [a.user_id, `New payment submitted for Order #${id} (TrxID ${String(transaction_id).trim()}).`]);
  });
  res.status(201).json({ ok: true });
}));

// Admin attaches a report / file link to an order item.
router.post('/:id/deliverables', auth('Admin'), wrap(async (req, res) => {
  const u = req.user;
  const { title, file_url, item_id } = req.body || {};
  if (!title || !file_url) bad('Title and file link are required');
  const orderId = Number(req.params.id);

  await withTx(u.id, async (c) => {
    const adm = await c.query('SELECT admin_id FROM admin_profile WHERE user_id = $1', [u.id]);
    const it = item_id
      ? await c.query('SELECT item_id FROM order_item WHERE item_id = $1 AND order_id = $2', [item_id, orderId])
      : await c.query('SELECT item_id FROM order_item WHERE order_id = $1 ORDER BY item_id LIMIT 1', [orderId]);
    if (!it.rows[0]) bad('Order item not found', 404);
    await c.query('INSERT INTO deliverable(item_id, uploaded_by, title, file_url) VALUES ($1,$2,$3,$4)',
      [it.rows[0].item_id, adm.rows[0].admin_id, title, file_url]);
    const cl = await c.query(
      `SELECT cp.user_id FROM service_order o JOIN client_profile cp ON cp.client_id = o.client_id WHERE o.order_id = $1`, [orderId]);
    await c.query('INSERT INTO notification(user_id, message) VALUES ($1,$2)',
      [cl.rows[0].user_id, `A new deliverable "${title}" was uploaded for Order #${orderId}.`]);
  });
  res.status(201).json({ ok: true });
}));

// Invoice data (used by the frontend invoice page). Client can only see their own.
router.get('/:id/invoice', auth(), wrap(async (req, res) => {
  const u = req.user;
  const { rows } = await query(
    `SELECT i.*, o.order_id, o.order_date, o.discount_amount, o.status, c.code AS coupon_code,
            ua.full_name, ua.email, cp.company_name, cp.address, cp.user_id
     FROM invoice i JOIN service_order o ON o.order_id = i.order_id
     JOIN client_profile cp ON cp.client_id = o.client_id
     JOIN user_account ua ON ua.user_id = cp.user_id
     LEFT JOIN coupon c ON c.coupon_id = o.coupon_id WHERE i.order_id = $1`, [Number(req.params.id)]);
  const inv = rows[0];
  if (!inv || (u.role !== 'Admin' && inv.user_id !== u.id)) bad('Invoice not found', 404);
  const items = (await query(
    `SELECT s.title, sp.package_name, oi.quantity, oi.unit_price FROM order_item oi
     JOIN service_package sp ON sp.package_id = oi.package_id JOIN service s ON s.service_id = sp.service_id
     WHERE oi.order_id = $1 ORDER BY oi.item_id`, [inv.order_id])).rows;
  const payment = (await query(
    `SELECT p.payment_status, p.transaction_id, pm.method_name FROM payment p JOIN payment_method pm ON pm.method_id = p.method_id
     WHERE p.order_id = $1 ORDER BY p.payment_id DESC LIMIT 1`, [inv.order_id])).rows[0] || null;
  res.json({ invoice: inv, items, payment });
}));

module.exports = router;
