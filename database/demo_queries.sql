-- ODMSMS demo queries for the viva. Run in pgAdmin Query Tool or:  psql -U postgres -d odmsms -f database/demo_queries.sql

-- 1. Triggers: automatic status history + notifications
SELECT order_id, old_status, new_status, remark, changed_at FROM order_status_history ORDER BY history_id;
SELECT user_id, message, is_read FROM notification ORDER BY notification_id DESC;

-- 2. Audit trigger log
SELECT audit_id, action, table_name, record_id, created_at FROM audit_log ORDER BY audit_id DESC LIMIT 10;

-- 3. Function: coupon validation (returns discount for a subtotal)
SELECT * FROM fn_check_coupon('WELCOME10', 8000);
SELECT * FROM fn_check_coupon('FLAT500', 8000);

-- 4. Views
SELECT * FROM v_sales_summary;
SELECT * FROM v_top_services;
SELECT * FROM v_monthly_orders;
SELECT * FROM v_service_ratings;

-- 5. Indexes
SELECT indexname, tablename FROM pg_indexes WHERE schemaname = 'public' ORDER BY tablename;

-- 6. Password hashing (bcrypt) - no plain text passwords
SELECT email, role, left(password_hash, 20) || '...' AS password_hash FROM user_account;

-- 7. JOIN + GROUP BY: top spending client
SELECT u.full_name, cp.company_name, SUM(o.total_amount) AS spent
FROM service_order o
JOIN client_profile cp ON cp.client_id = o.client_id
JOIN user_account u    ON u.user_id = cp.user_id
WHERE o.status <> 'Cancelled'
GROUP BY u.full_name, cp.company_name
ORDER BY spent DESC;

-- 8. Average rating per service
SELECT s.title, ROUND(AVG(r.rating), 1) AS avg_rating, COUNT(*) AS reviews
FROM service s JOIN review r ON r.service_id = s.service_id
GROUP BY s.title;

-- 9. Orders without a verified payment (NOT EXISTS)
SELECT o.order_id, o.status FROM service_order o
WHERE NOT EXISTS (SELECT 1 FROM payment p WHERE p.order_id = o.order_id AND p.payment_status = 'Verified');

-- 10. Constraint / trigger demo (should fail with an error)
-- INSERT INTO review(order_id, client_id, service_id, rating) VALUES (1, 1, 3, 9);           -- CHECK rating 1..5
-- UPDATE service_order SET status = 'In Progress' WHERE order_id = 999;                       -- no such order
