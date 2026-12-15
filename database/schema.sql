-- ODMSMS: Online Digital Marketing Service Management System
-- PostgreSQL schema: 18 tables, constraints, triggers, functions, views, indexes
-- Run: psql -U postgres -d odmsms -f db/schema.sql

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DROP VIEW  IF EXISTS v_service_ratings, v_top_services, v_monthly_orders, v_sales_summary CASCADE;
DROP TABLE IF EXISTS notification, review, deliverable, invoice, payment, payment_method,
  order_status_history, order_item, service_order, coupon, service_package, service,
  service_category, audit_log, access_log, admin_profile, client_profile, user_account CASCADE;
DROP TYPE IF EXISTS user_role, account_status, order_status, payment_status, discount_type, service_status CASCADE;

-- ENUM types
CREATE TYPE user_role       AS ENUM ('Client', 'Admin');
CREATE TYPE account_status  AS ENUM ('Active', 'Suspended');
CREATE TYPE order_status    AS ENUM ('Pending', 'Confirmed', 'In Progress', 'Completed', 'Cancelled');
CREATE TYPE payment_status  AS ENUM ('Pending', 'Verified', 'Failed');
CREATE TYPE discount_type   AS ENUM ('Percentage', 'Fixed');
CREATE TYPE service_status  AS ENUM ('Active', 'Inactive');

-- ============ Module 1: Users & Security ============
CREATE TABLE user_account (
  user_id       SERIAL PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash TEXT         NOT NULL,
  phone         VARCHAR(20),
  role          user_role      NOT NULL DEFAULT 'Client',
  status        account_status NOT NULL DEFAULT 'Active',
  created_at    TIMESTAMPTZ    NOT NULL DEFAULT now()
);

CREATE TABLE client_profile (
  client_id     SERIAL PRIMARY KEY,
  user_id       INT NOT NULL UNIQUE REFERENCES user_account(user_id) ON DELETE CASCADE,
  company_name  VARCHAR(150),
  business_type VARCHAR(100),
  address       VARCHAR(255),
  website_url   VARCHAR(255)
);

CREATE TABLE admin_profile (
  admin_id    SERIAL PRIMARY KEY,
  user_id     INT NOT NULL UNIQUE REFERENCES user_account(user_id) ON DELETE CASCADE,
  designation VARCHAR(100),
  bio         TEXT
);

CREATE TABLE access_log (
  log_id      SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES user_account(user_id) ON DELETE CASCADE,
  login_time  TIMESTAMPTZ NOT NULL DEFAULT now(),
  logout_time TIMESTAMPTZ,
  ip_address  VARCHAR(64)
);

CREATE TABLE audit_log (
  audit_id   SERIAL PRIMARY KEY,
  user_id    INT REFERENCES user_account(user_id) ON DELETE SET NULL,
  action     VARCHAR(10)  NOT NULL CHECK (action IN ('INSERT','UPDATE','DELETE')),
  table_name VARCHAR(60)  NOT NULL,
  record_id  INT,
  details    JSONB,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ============ Module 2: Service Catalog ============
CREATE TABLE service_category (
  category_id   SERIAL PRIMARY KEY,
  category_name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE service (
  service_id  SERIAL PRIMARY KEY,
  category_id INT NOT NULL REFERENCES service_category(category_id),
  admin_id    INT NOT NULL REFERENCES admin_profile(admin_id),
  title       VARCHAR(150) NOT NULL,
  description TEXT,
  base_price  NUMERIC(12,2) NOT NULL CHECK (base_price >= 0),
  status      service_status NOT NULL DEFAULT 'Active',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE service_package (
  package_id    SERIAL PRIMARY KEY,
  service_id    INT NOT NULL REFERENCES service(service_id) ON DELETE CASCADE,
  package_name  VARCHAR(20) NOT NULL CHECK (package_name IN ('Basic','Standard','Premium')),
  price         NUMERIC(12,2) NOT NULL CHECK (price >= 0),
  duration_days INT NOT NULL CHECK (duration_days > 0),
  features      TEXT,
  UNIQUE (service_id, package_name)
);

CREATE TABLE coupon (
  coupon_id      SERIAL PRIMARY KEY,
  code           VARCHAR(40) NOT NULL UNIQUE,
  discount_type  discount_type NOT NULL,
  discount_value NUMERIC(12,2) NOT NULL CHECK (discount_value > 0),
  expiry_date    DATE,
  usage_limit    INT CHECK (usage_limit > 0),
  used_count     INT NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK (discount_type <> 'Percentage' OR discount_value <= 100)
);

-- ============ Module 3: Orders & Payments ============
CREATE TABLE service_order (
  order_id        SERIAL PRIMARY KEY,
  client_id       INT NOT NULL REFERENCES client_profile(client_id),
  coupon_id       INT REFERENCES coupon(coupon_id),
  order_date      TIMESTAMPTZ NOT NULL DEFAULT now(),
  total_amount    NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),   -- net payable
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  status          order_status NOT NULL DEFAULT 'Pending'
);

CREATE TABLE order_item (
  item_id           SERIAL PRIMARY KEY,
  order_id          INT NOT NULL REFERENCES service_order(order_id) ON DELETE CASCADE,
  package_id        INT NOT NULL REFERENCES service_package(package_id),
  quantity          INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price        NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  requirement_notes TEXT
);

CREATE TABLE order_status_history (
  history_id SERIAL PRIMARY KEY,
  order_id   INT NOT NULL REFERENCES service_order(order_id) ON DELETE CASCADE,
  old_status order_status,
  new_status order_status NOT NULL,
  changed_by INT REFERENCES user_account(user_id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  remark     TEXT
);

CREATE TABLE payment_method (
  method_id   SERIAL PRIMARY KEY,
  method_name VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE payment (
  payment_id     SERIAL PRIMARY KEY,
  order_id       INT NOT NULL REFERENCES service_order(order_id) ON DELETE CASCADE,
  method_id      INT NOT NULL REFERENCES payment_method(method_id),
  amount         NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  transaction_id VARCHAR(80) NOT NULL UNIQUE,
  payment_status payment_status NOT NULL DEFAULT 'Pending',
  paid_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  verified_by    INT REFERENCES admin_profile(admin_id),
  verified_at    TIMESTAMPTZ
);

CREATE TABLE invoice (
  invoice_id     SERIAL PRIMARY KEY,
  order_id       INT NOT NULL UNIQUE REFERENCES service_order(order_id) ON DELETE CASCADE,
  invoice_number VARCHAR(30) NOT NULL UNIQUE,
  tax_amount     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount   NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
  issued_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ Module 4: Delivery & Feedback ============
CREATE TABLE deliverable (
  deliverable_id SERIAL PRIMARY KEY,
  item_id        INT NOT NULL REFERENCES order_item(item_id) ON DELETE CASCADE,
  uploaded_by    INT NOT NULL REFERENCES admin_profile(admin_id),
  title          VARCHAR(200) NOT NULL,
  file_url       TEXT NOT NULL,
  uploaded_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE review (
  review_id  SERIAL PRIMARY KEY,
  order_id   INT NOT NULL REFERENCES service_order(order_id) ON DELETE CASCADE,
  client_id  INT NOT NULL REFERENCES client_profile(client_id),
  service_id INT NOT NULL REFERENCES service(service_id) ON DELETE CASCADE,
  rating     INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id, service_id)
);

CREATE TABLE notification (
  notification_id SERIAL PRIMARY KEY,
  user_id         INT NOT NULL REFERENCES user_account(user_id) ON DELETE CASCADE,
  message         TEXT NOT NULL,
  is_read         BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============ Indexes ============
CREATE INDEX idx_service_category   ON service(category_id);
CREATE INDEX idx_package_service    ON service_package(service_id);
CREATE INDEX idx_order_client       ON service_order(client_id);
CREATE INDEX idx_order_status       ON service_order(status);
CREATE INDEX idx_item_order         ON order_item(order_id);
CREATE INDEX idx_history_order      ON order_status_history(order_id);
CREATE INDEX idx_payment_order      ON payment(order_id);
CREATE INDEX idx_payment_status     ON payment(payment_status);
CREATE INDEX idx_notification_user  ON notification(user_id, is_read);
CREATE INDEX idx_review_service     ON review(service_id);
CREATE INDEX idx_audit_created      ON audit_log(created_at DESC);

-- ============ Functions ============

-- Coupon validation at the database level. Returns the discount for a subtotal
-- or raises an exception when the coupon is invalid / expired / exhausted.
CREATE OR REPLACE FUNCTION fn_check_coupon(p_code TEXT, p_subtotal NUMERIC)
RETURNS TABLE (coupon_id INT, discount_amount NUMERIC) AS $$
DECLARE c coupon%ROWTYPE;
BEGIN
  SELECT * INTO c FROM coupon WHERE upper(code) = upper(trim(p_code));
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid coupon code'; END IF;
  IF NOT c.is_active THEN RAISE EXCEPTION 'This coupon is not active'; END IF;
  IF c.expiry_date IS NOT NULL AND c.expiry_date < CURRENT_DATE THEN
    RAISE EXCEPTION 'This coupon has expired';
  END IF;
  IF c.usage_limit IS NOT NULL AND c.used_count >= c.usage_limit THEN
    RAISE EXCEPTION 'This coupon has reached its usage limit';
  END IF;
  coupon_id := c.coupon_id;
  IF c.discount_type = 'Percentage' THEN
    discount_amount := ROUND(p_subtotal * c.discount_value / 100, 2);
  ELSE
    discount_amount := LEAST(c.discount_value, p_subtotal);
  END IF;
  RETURN NEXT;
END $$ LANGUAGE plpgsql;

-- Generic audit trigger. TG_ARGV[0] = primary key column name.
CREATE OR REPLACE FUNCTION fn_audit() RETURNS TRIGGER AS $$
DECLARE rec JSONB; uid INT;
BEGIN
  uid := NULLIF(current_setting('app.user_id', true), '')::INT;
  IF TG_OP = 'DELETE' THEN rec := to_jsonb(OLD); ELSE rec := to_jsonb(NEW); END IF;
  INSERT INTO audit_log(user_id, action, table_name, record_id, details)
  VALUES (uid, TG_OP, TG_TABLE_NAME, (rec ->> TG_ARGV[0])::INT, rec);
  RETURN NULL;
END $$ LANGUAGE plpgsql;

-- Status history + client notification + payment guard
CREATE OR REPLACE FUNCTION fn_order_status_history() RETURNS TRIGGER AS $$
DECLARE
  uid INT := NULLIF(current_setting('app.user_id', true), '')::INT;
  rmk TEXT := NULLIF(current_setting('app.remark', true), '');
  client_user INT;
  msg TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO order_status_history(order_id, old_status, new_status, changed_by, remark)
    VALUES (NEW.order_id, NULL, NEW.status, uid, COALESCE(rmk, 'Order placed'));
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    -- work cannot start before a payment is verified
    IF NEW.status IN ('In Progress', 'Completed') AND NOT EXISTS (
      SELECT 1 FROM payment WHERE order_id = NEW.order_id AND payment_status = 'Verified') THEN
      RAISE EXCEPTION 'Order #% has no verified payment', NEW.order_id;
    END IF;

    INSERT INTO order_status_history(order_id, old_status, new_status, changed_by, remark)
    VALUES (NEW.order_id, OLD.status, NEW.status, uid, rmk);

    SELECT cp.user_id INTO client_user FROM client_profile cp WHERE cp.client_id = NEW.client_id;
    msg := CASE NEW.status
      WHEN 'Completed' THEN format('Your Order #%s has been marked Completed. You can now download deliverables and leave a review.', NEW.order_id)
      WHEN 'Confirmed' THEN format('Your Order #%s has been confirmed. Work will start soon.', NEW.order_id)
      WHEN 'In Progress' THEN format('Work on your Order #%s is now In Progress.', NEW.order_id)
      WHEN 'Cancelled' THEN format('Your Order #%s has been cancelled.', NEW.order_id)
      ELSE format('Your Order #%s status changed to %s.', NEW.order_id, NEW.status)
    END;
    INSERT INTO notification(user_id, message) VALUES (client_user, msg);
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

-- ============ Triggers ============
CREATE TRIGGER trg_order_status
AFTER INSERT OR UPDATE ON service_order
FOR EACH ROW EXECUTE FUNCTION fn_order_status_history();

CREATE TRIGGER trg_audit_service  AFTER INSERT OR UPDATE OR DELETE ON service         FOR EACH ROW EXECUTE FUNCTION fn_audit('service_id');
CREATE TRIGGER trg_audit_package  AFTER INSERT OR UPDATE OR DELETE ON service_package FOR EACH ROW EXECUTE FUNCTION fn_audit('package_id');
CREATE TRIGGER trg_audit_coupon   AFTER INSERT OR UPDATE OR DELETE ON coupon          FOR EACH ROW EXECUTE FUNCTION fn_audit('coupon_id');
CREATE TRIGGER trg_audit_order    AFTER INSERT OR UPDATE OR DELETE ON service_order   FOR EACH ROW EXECUTE FUNCTION fn_audit('order_id');
CREATE TRIGGER trg_audit_payment  AFTER INSERT OR UPDATE OR DELETE ON payment         FOR EACH ROW EXECUTE FUNCTION fn_audit('payment_id');

-- ============ Views (analytics) ============
CREATE VIEW v_service_ratings AS
SELECT service_id, ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS review_count
FROM review GROUP BY service_id;

CREATE VIEW v_top_services AS
SELECT s.service_id, s.title,
       COUNT(DISTINCT oi.order_id) AS orders_count,
       COALESCE(SUM(oi.unit_price * oi.quantity), 0) AS revenue
FROM service s
JOIN service_package sp ON sp.service_id = s.service_id
JOIN order_item oi      ON oi.package_id = sp.package_id
JOIN service_order o    ON o.order_id = oi.order_id AND o.status <> 'Cancelled'
GROUP BY s.service_id, s.title
ORDER BY revenue DESC;

CREATE VIEW v_monthly_orders AS
SELECT date_trunc('month', order_date) AS month,
       COUNT(*) AS orders_count,
       SUM(total_amount) AS order_value
FROM service_order WHERE status <> 'Cancelled'
GROUP BY 1 ORDER BY 1;

CREATE VIEW v_sales_summary AS
SELECT
  (SELECT COALESCE(SUM(amount), 0) FROM payment WHERE payment_status = 'Verified') AS total_revenue,
  (SELECT COUNT(*) FROM service_order)                                           AS total_orders,
  (SELECT COUNT(*) FROM payment WHERE payment_status = 'Pending')                AS pending_payments,
  (SELECT COUNT(*) FROM service_order WHERE status IN ('Confirmed','In Progress')) AS active_orders,
  (SELECT COUNT(*) FROM user_account WHERE role = 'Client')                      AS total_clients;
