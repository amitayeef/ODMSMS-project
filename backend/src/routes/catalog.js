const express = require('express');
const { query } = require('../db');
const { bad, auth, wrap } = require('../auth');

const router = express.Router();

// Catalog for logged-in users: active services with packages and ratings.
router.get('/services', auth(), wrap(async (req, res) => {
  const cat = req.query.cat;
  const params = [];
  let where = "s.status = 'Active'";
  if (cat) { params.push(cat); where += ` AND s.category_id = $${params.length}`; }

  const services = await query(
    `SELECT s.service_id, s.title, s.description, s.category_id, c.category_name,
            COALESCE(r.avg_rating, 0) AS avg_rating, COALESCE(r.review_count, 0) AS review_count,
            (SELECT json_agg(json_build_object('package_id', p.package_id, 'package_name', p.package_name,
                      'price', p.price, 'duration_days', p.duration_days, 'features', p.features)
                      ORDER BY p.price) FROM service_package p WHERE p.service_id = s.service_id) AS packages
     FROM service s
     JOIN service_category c ON c.category_id = s.category_id
     LEFT JOIN v_service_ratings r ON r.service_id = s.service_id
     WHERE ${where} ORDER BY c.category_name, s.title`, params);

  const [categories, coupons] = await Promise.all([
    query('SELECT * FROM service_category ORDER BY category_name'),
    query(`SELECT code, discount_type, discount_value FROM coupon
           WHERE is_active AND (expiry_date IS NULL OR expiry_date >= CURRENT_DATE)
             AND (usage_limit IS NULL OR used_count < usage_limit) ORDER BY coupon_id`),
  ]);
  res.json({ services: services.rows, categories: categories.rows, coupons: coupons.rows });
}));

router.get('/payment-methods', auth(), wrap(async (req, res) => {
  const { rows } = await query('SELECT * FROM payment_method ORDER BY method_id');
  res.json({ methods: rows });
}));

// Coupon check uses the database function fn_check_coupon().
router.post('/coupons/validate', auth(), wrap(async (req, res) => {
  const { code, subtotal } = req.body || {};
  if (!code) bad('Enter a coupon code');
  try {
    const { rows } = await query('SELECT * FROM fn_check_coupon($1, $2)', [code, subtotal || 0]);
    res.json({ coupon_id: rows[0].coupon_id, discount: Number(rows[0].discount_amount) });
  } catch (e) {
    if (e.code === 'P0001') bad(e.message);
    throw e;
  }
}));

module.exports = router;
