-- ODMSMS seed data. Run after schema.sql:  psql -U postgres -d odmsms -f db/seed.sql
-- Demo logins:  admin@odmsms.com / admin123   |   rafiq@example.com / client123

INSERT INTO user_account (full_name, email, password_hash, phone, role) VALUES
 ('Omar Marketing Engineer', 'admin@odmsms.com',  crypt('admin123',  gen_salt('bf', 10)), '01700000001', 'Admin'),
 ('Rafiq Online Shop',       'rafiq@example.com', crypt('client123', gen_salt('bf', 10)), '01800000002', 'Client');

INSERT INTO admin_profile (user_id, designation, bio)
VALUES (1, 'Digital Marketing Engineer', 'Runs the agency platform.');

INSERT INTO client_profile (user_id, company_name, business_type, address, website_url)
VALUES (2, 'Chattogram Fashion Mart', 'F-Commerce / Online Shop', 'GEC Circle, Chattogram', 'https://ctgfashion.example.com');

INSERT INTO service_category (category_name) VALUES
 ('Graphic Design'), ('SEO & Search Ads'), ('Social Media Ads'), ('Web Development');

INSERT INTO payment_method (method_name) VALUES ('bKash'), ('Nagad'), ('Bank Transfer'), ('Card');

INSERT INTO coupon (code, discount_type, discount_value, expiry_date, usage_limit) VALUES
 ('WELCOME10', 'Percentage', 10,  CURRENT_DATE + 365, 100),
 ('FLAT500',   'Fixed',      500, CURRENT_DATE + 365, 50);

-- Services (admin_id = 1)
INSERT INTO service (category_id, admin_id, title, description, base_price) VALUES
 (1, 1, 'Logo & Social Media Design',        'Professional logo, brand kit and social media post designs.', 1500),
 (2, 1, 'Complete Website SEO Optimization', 'On-page SEO, keyword research, speed optimization, and monthly audit.', 6000),
 (3, 1, 'Facebook & Instagram Ads Campaign', 'High-converting sales and lead generation campaigns with pixel setup.', 3500),
 (4, 1, 'E-Commerce Landing Page Development','Fast, mobile-friendly product landing page with order form.', 8000);

INSERT INTO service_package (service_id, package_name, price, duration_days, features) VALUES
 (1, 'Basic',    1500, 3,  '1 Logo Concept, 2 Revisions, PNG/JPG Files'),
 (1, 'Standard', 3500, 7,  '3 Logo Concepts, Brand Kit, 5 Social Post Designs'),
 (2, 'Basic',    6000, 14, '10 Keywords Research, On-Page SEO for 5 Pages'),
 (2, 'Premium', 14000, 30, 'Full Technical SEO, Backlinks & Competitor Audit Report'),
 (3, 'Basic',    3500, 7,  '1 Ad Campaign, Audience Research, 7 Days Monitoring'),
 (3, 'Standard', 7000, 15, '3 Ad Campaigns, Pixel & Retargeting, Weekly Report'),
 (3, 'Premium', 12000, 30, 'Full Funnel Ads, A/B Testing, Daily Optimization & Live Dashboard'),
 (4, 'Standard', 8000, 10, 'Responsive Landing Page, Order Form & Speed Optimization');

-- Sample completed order #1 (triggers write the status history and notifications)
SELECT set_config('app.user_id', '2', false);
INSERT INTO service_order (client_id, coupon_id, total_amount, discount_amount, status)
VALUES (1, 2, 6500, 500, 'Pending');
INSERT INTO order_item (order_id, package_id, quantity, unit_price, requirement_notes)
VALUES (1, 6, 1, 7000, 'Boost winter jacket collection targeting Dhaka & Chattogram buyers.');
UPDATE coupon SET used_count = used_count + 1 WHERE coupon_id = 2;
INSERT INTO invoice (order_id, invoice_number, tax_amount, total_amount)
VALUES (1, 'INV-2026-1001', 0, 6500);
INSERT INTO payment (order_id, method_id, amount, transaction_id) VALUES (1, 1, 6500, 'BKX99887766');

SELECT set_config('app.user_id', '1', false);
UPDATE payment SET payment_status = 'Verified', verified_by = 1, verified_at = now() WHERE payment_id = 1;
SELECT set_config('app.remark', 'bKash TrxID verified', false);
UPDATE service_order SET status = 'Confirmed' WHERE order_id = 1;
SELECT set_config('app.remark', 'Campaign launched on Meta Ads Manager', false);
UPDATE service_order SET status = 'In Progress' WHERE order_id = 1;
SELECT set_config('app.remark', 'Final ROI report uploaded', false);
UPDATE service_order SET status = 'Completed' WHERE order_id = 1;
SELECT set_config('app.remark', '', false);

INSERT INTO deliverable (item_id, uploaded_by, title, file_url)
VALUES (1, 1, 'Winter Campaign ROI & Reach Report (PDF)', '#');

INSERT INTO review (order_id, client_id, service_id, rating, comment)
VALUES (1, 1, 3, 5, 'Great results, sales increased within a week.');

-- Keep only the latest notification unread
UPDATE notification SET is_read = TRUE WHERE notification_id < (SELECT MAX(notification_id) FROM notification);
