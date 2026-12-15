# ODMSMS — Online Digital Marketing Service Management System

CSE-2424 Database Management System Lab project. The project has **three folders**:

| Folder | What it is | Technology | Port |
|---|---|---|---|
| `database/` | All SQL: tables, constraints, indexes, functions, triggers, views, sample data | PostgreSQL 16 | 5432 |
| `backend/`  | REST API: login, orders, payments, coupons, admin, transactions | Node.js + Express, pg, bcrypt, JWT | 4000 |
| `frontend/` | Client portal + Admin dashboard (what the user sees) | Next.js 14 (React) + Bootstrap | 3000 |

The browser talks only to the **frontend**. The frontend forwards every `/api/...` call to the **backend**,
and only the backend talks to the **database**.

```
Browser -> frontend (3000) -> backend (4000) -> PostgreSQL (5432)
```

## Setup (Windows, use Command Prompt in VS Code)

You need Node.js 18+ and PostgreSQL. Open the `ODMSMS-project` folder in VS Code.

**1. Create the database** (PowerShell: first run `$env:Path += ";C:\Program Files\PostgreSQL\16\bin"`):
```
createdb -U postgres odmsms
```

**2. Backend** — Terminal 1:
```
cd backend
copy .env.example .env
```
Open `backend\.env` and put your PostgreSQL password in `DATABASE_URL`, then:
```
npm install
npm run db:setup
npm run dev
```
`db:setup` creates all tables and sample data (run it only once, it recreates everything).
You should see `ODMSMS backend running on http://localhost:4000`.

**3. Frontend** — Terminal 2 (click `+` for a new terminal):
```
cd frontend
npm install
npm run dev
```

**4. Open** http://localhost:3000

| Role   | Email              | Password  |
|--------|--------------------|-----------|
| Admin  | admin@odmsms.com   | admin123  |
| Client | rafiq@example.com  | client123 |

Both terminals must stay open while the site is running.

## Where is the code?

**database/**
- `schema.sql` — 18 tables, ENUMs, PK/FK/UNIQUE/CHECK, 11 indexes, functions, triggers, 4 views
- `seed.sql` — sample admin, client, services, coupons, one completed order
- `demo_queries.sql` — queries to show in the viva (triggers, views, function, joins)

**backend/**
- `server.js` — starts the API
- `src/db.js` — database connection and transactions (`withTx`)
- `src/auth.js` — JWT login check, role guard, error handling
- `src/routes/auth.js` — login, register, logout
- `src/routes/catalog.js` — services, payment methods, coupon check
- `src/routes/orders.js` — place order (transaction), status, payment, deliverables, invoice
- `src/routes/payments.js` — admin verifies or rejects payments
- `src/routes/client.js` — reviews, notifications, business profile
- `src/routes/admin.js` — dashboard stats, services, coupons, clients, reviews, audit log

**frontend/**
- `components/ClientPortal.js` — client: browse and order, orders and payments, notifications, profile
- `components/AdminPanel.js` — admin: dashboard, orders, payments, services, coupons, clients, reviews, audit
- `app/login/page.js` — login and register page
- `app/invoice/[id]/page.js` — printable invoice
- `app/client/page.js`, `app/admin/page.js` — role check before showing a portal
- `next.config.js` — forwards `/api` to the backend

## Database concepts and where to show them

- **PK / FK / UNIQUE / CHECK / ENUM:** `database/schema.sql` (tables section)
- **Indexes:** `schema.sql`, section `Indexes`
- **Function:** `fn_check_coupon()` — coupon validation
- **Triggers:** `trg_order_status` (status history + client notification + blocks work without verified payment),
  `trg_audit_*` (audit log)
- **Views:** `v_sales_summary`, `v_top_services`, `v_monthly_orders`, `v_service_ratings`
- **Transaction (ACID):** `backend/src/db.js` `withTx()`, used in `backend/src/routes/orders.js` (order + items + coupon + invoice saved together; coupon row locked with `FOR UPDATE`)
- **Password hashing:** bcrypt in `backend/src/routes/auth.js`
- **SQL injection safe:** all queries use `$1, $2` parameters

Order lifecycle: Pending -> Confirmed (after admin verifies payment) -> In Progress -> Completed, or Cancelled.
