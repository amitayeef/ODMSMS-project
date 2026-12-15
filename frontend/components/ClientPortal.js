'use client';
import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { api, taka, dt, STATUS_CLASS } from '@/lib/client';

export function Topbar({ title, welcome, admin }) {
  const router = useRouter();
  async function logout() { await api('/api/auth/logout', 'POST'); router.push('/login'); router.refresh(); }
  return (
    <div className={`topbar ${admin ? 'admin' : ''} py-3 mb-4`}>
      <div className="container d-flex justify-content-between align-items-center flex-wrap gap-2">
        <h4 className="mb-0 fw-bold">{title}</h4>
        <div className="d-flex align-items-center gap-3">
          <span>{welcome}</span>
          <button className="btn btn-outline-light btn-sm" onClick={logout}>Logout</button>
        </div>
      </div>
    </div>
  );
}

export default function ClientPortal({ user }) {
  const [tab, setTab] = useState('browse');
  const [orders, setOrders] = useState([]);
  const [unread, setUnread] = useState(0);
  const [toast, setToast] = useState(null);

  const loadOrders = useCallback(async () => setOrders((await api('/api/orders')).orders), []);
  const loadUnread = useCallback(async () => setUnread((await api('/api/notifications')).unread), []);
  useEffect(() => { loadOrders(); loadUnread(); }, [loadOrders, loadUnread]);

  const flash = (type, msg) => { setToast({ type, msg }); setTimeout(() => setToast(null), 4000); };
  const refresh = () => { loadOrders(); loadUnread(); };

  const TabBtn = ({ id, children }) => (
    <button className={`btn ${tab === id ? 'btn-primary' : 'btn-link text-decoration-none'}`} onClick={() => setTab(id)}>{children}</button>
  );

  return (
    <>
      <Topbar title="ODMSMS Client Portal" welcome={<>Welcome, <b>{user.name}</b>{user.company ? ` (${user.company})` : ''}</>} />
      <div className="container pb-5">
        <div className="nav-tabs-card mb-3 d-flex flex-wrap gap-1">
          <TabBtn id="browse">Browse Services &amp; Order</TabBtn>
          <TabBtn id="orders">My Orders &amp; Payments ({orders.length})</TabBtn>
          <TabBtn id="notif">Notifications {unread > 0 && <span className="badge bg-danger">{unread}</span>}</TabBtn>
          <TabBtn id="profile">Business Profile</TabBtn>
        </div>
        {toast && <div className={`alert alert-${toast.type} py-2`}>{toast.msg}</div>}
        {tab === 'browse' && <Browse flash={flash} onOrdered={() => { refresh(); setTab('orders'); }} />}
        {tab === 'orders' && <Orders orders={orders} flash={flash} refresh={refresh} />}
        {tab === 'notif' && <Notifications onRead={loadUnread} />}
        {tab === 'profile' && <Profile flash={flash} />}
      </div>
    </>
  );
}

/* ---------------- Browse & order ---------------- */
function Browse({ flash, onOrdered }) {
  const [cat, setCat] = useState('');
  const [data, setData] = useState({ services: [], categories: [], coupons: [] });
  const [sel, setSel] = useState(null); // { service, pkg }

  useEffect(() => { api('/api/services' + (cat ? `?cat=${cat}` : '')).then(setData); }, [cat]);

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div className="d-flex flex-wrap gap-2 align-items-center">
          <b>Filter Category:</b>
          <button className={`btn btn-sm ${!cat ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setCat('')}>All</button>
          {data.categories.map((c) => (
            <button key={c.category_id} className={`btn btn-sm ${String(cat) === String(c.category_id) ? 'btn-primary' : 'btn-outline-primary'}`}
              onClick={() => setCat(c.category_id)}>{c.category_name}</button>))}
        </div>
        {data.coupons.length > 0 && (
          <span className="badge bg-success-subtle text-success-emphasis border border-success-subtle p-2">
            Active Coupons: {data.coupons.map((c) => `${c.code} (${c.discount_type === 'Percentage' ? Number(c.discount_value) + '% off' : taka(c.discount_value) + ' off'})`).join(' | ')}
          </span>)}
      </div>
      <div className="row g-3">
        {data.services.map((s) => (
          <div key={s.service_id} className="col-lg-6">
            <div className="card-soft p-3 h-100">
              <div className="d-flex justify-content-between">
                <span className="badge bg-primary-subtle text-primary-emphasis">{s.category_name}</span>
                <span className="text-warning fw-bold">★ {Number(s.avg_rating).toFixed(1)} ({s.review_count} reviews)</span>
              </div>
              <h5 className="fw-bold mt-2">{s.title}</h5>
              <p className="text-muted">{s.description}</p>
              {(s.packages || []).map((p) => (
                <div key={p.package_id} className="d-flex justify-content-between align-items-center border-top py-2">
                  <div>
                    <span className="badge bg-dark me-2">{p.package_name}</span><span className="text-muted">({p.duration_days} days)</span>
                    <div className="text-muted small mt-1">{p.features}</div>
                  </div>
                  <div className="text-end">
                    <div className="fw-bold text-primary fs-5">{taka(p.price)}</div>
                    <button className="btn btn-outline-primary btn-sm" onClick={() => setSel({ service: s, pkg: p })}>Order</button>
                  </div>
                </div>))}
            </div>
          </div>))}
        {!data.services.length && <div className="text-muted">No services found.</div>}
      </div>
      {sel && <OrderModal sel={sel} onClose={() => setSel(null)} flash={flash} onOrdered={() => { setSel(null); onOrdered(); }} />}
    </>
  );
}

function OrderModal({ sel, onClose, flash, onOrdered }) {
  const { service, pkg } = sel;
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState('');
  const [code, setCode] = useState('');
  const [applied, setApplied] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const subtotal = Number(pkg.price) * qty;
  const discount = applied ? Math.min(applied.discount, subtotal) : 0;

  async function apply() {
    setErr(''); setApplied(null);
    try { const d = await api('/api/coupons/validate', 'POST', { code, subtotal }); setApplied({ ...d, code }); }
    catch (e) { setErr(e.message); }
  }
  async function place() {
    setBusy(true); setErr('');
    try {
      await api('/api/orders', 'POST', { items: [{ package_id: pkg.package_id, quantity: qty, notes }], coupon_code: applied ? applied.code : '' });
      flash('success', 'Order placed. Now submit your payment from My Orders.');
      onOrdered();
    } catch (e) { setErr(e.message); setBusy(false); }
  }

  return (
    <div className="modal-backdrop-custom" onClick={onClose}>
      <div className="card-soft p-4 mx-auto mt-5" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <h5 className="fw-bold">Place Order</h5>
        <div className="mb-3">{service.title} — <span className="badge bg-dark">{pkg.package_name}</span> · {taka(pkg.price)} · {pkg.duration_days} days</div>
        <label className="form-label">Quantity</label>
        <input type="number" min="1" className="form-control mb-2" value={qty} onChange={(e) => { setQty(Math.max(1, +e.target.value || 1)); setApplied(null); }} />
        <label className="form-label">Requirement Notes</label>
        <textarea className="form-control mb-2" rows="3" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Describe what you need…" />
        <label className="form-label">Coupon Code (optional)</label>
        <div className="input-group mb-2">
          <input className="form-control" value={code} onChange={(e) => { setCode(e.target.value); setApplied(null); }} />
          <button className="btn btn-outline-success" type="button" onClick={apply} disabled={!code.trim()}>Apply</button>
        </div>
        {applied && <div className="text-success small mb-2">Coupon applied: -{taka(applied.discount)}</div>}
        {err && <div className="alert alert-danger py-2">{err}</div>}
        <div className="border rounded p-2 mb-3">
          <div className="d-flex justify-content-between"><span>Subtotal</span><b>{taka(subtotal)}</b></div>
          <div className="d-flex justify-content-between text-success"><span>Discount</span><b>-{taka(discount)}</b></div>
          <div className="d-flex justify-content-between fs-5"><span>Net Total</span><b className="text-primary">{taka(subtotal - discount)}</b></div>
        </div>
        <div className="d-flex gap-2 justify-content-end">
          <button className="btn btn-light" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={place} disabled={busy}>Confirm Order</button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Orders & payments ---------------- */
function Orders({ orders, flash, refresh }) {
  const [methods, setMethods] = useState([]);
  useEffect(() => { api('/api/payment-methods').then((d) => setMethods(d.methods)); }, []);
  if (!orders.length) return <div className="text-muted">You have no orders yet.</div>;
  return orders.map((o) => <OrderCard key={o.order_id} o={o} methods={methods} flash={flash} refresh={refresh} />);
}

function OrderCard({ o, methods, flash, refresh }) {
  const [pay, setPay] = useState({ method_id: '', transaction_id: '' });
  const subtotal = (o.items || []).reduce((a, i) => a + Number(i.unit_price) * i.quantity, 0);
  const lastPay = (o.payments || []).slice(-1)[0];
  const canPay = o.status === 'Pending' && (!lastPay || lastPay.status === 'Failed');
  const title = (o.items || []).map((i) => `${i.service_title} (${i.package_name} x${i.quantity})`).join(', ');
  const notes = (o.items || []).map((i) => i.notes).filter(Boolean).join(' / ');

  async function submitPay(e) {
    e.preventDefault();
    try { await api(`/api/orders/${o.order_id}/payment`, 'POST', pay); flash('success', 'Payment submitted. Waiting for admin verification.'); refresh(); }
    catch (x) { flash('danger', x.message); }
  }

  return (
    <div className="card-soft mb-3">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 p-3 border-bottom">
        <div><b className="fs-5 me-2">Order #{o.order_id}</b><span className="text-muted">{title}</span></div>
        <div className="d-flex gap-2 align-items-center">
          <span className={`badge ${STATUS_CLASS[o.status]}`}>{o.status}</span>
          {o.invoice_number && <a className="badge text-bg-light border text-decoration-none" target="_blank" href={`/invoice/${o.order_id}`}>Invoice: {o.invoice_number}</a>}
        </div>
      </div>
      <div className="row p-3 g-4">
        <div className="col-lg-4">
          <div className="section-label mb-2">Billing &amp; Requirements</div>
          <div>Subtotal: <b>{taka(subtotal)}</b></div>
          {Number(o.discount_amount) > 0 && <div>Discount ({o.coupon_code}): <b className="text-success">-{taka(o.discount_amount)}</b></div>}
          <div>Net Total: <b className="text-primary fs-5">{taka(o.total_amount)}</b></div>
          {notes && <div className="mt-2"><b>Notes:</b> <span className="text-muted">{notes}</span></div>}
          <div className="border rounded p-2 mt-2 bg-light">
            <b>Payment Status:</b>{' '}
            {lastPay ? <span className={lastPay.status === 'Verified' ? 'text-success fw-bold' : lastPay.status === 'Failed' ? 'text-danger fw-bold' : 'text-warning fw-bold'}>{lastPay.status} ({lastPay.transaction_id})</span>
              : <span className="text-muted">Not submitted</span>}
          </div>
          {canPay && (
            <form onSubmit={submitPay} className="border rounded p-2 mt-2">
              <div className="small fw-bold mb-1">{lastPay ? 'Payment failed — submit again' : `Pay ${taka(o.total_amount)}`}</div>
              <select className="form-select form-select-sm mb-2" required value={pay.method_id} onChange={(e) => setPay({ ...pay, method_id: e.target.value })}>
                <option value="">Payment method…</option>
                {methods.map((m) => <option key={m.method_id} value={m.method_id}>{m.method_name}</option>)}
              </select>
              <input className="form-control form-control-sm mb-2" placeholder="Transaction ID" required value={pay.transaction_id} onChange={(e) => setPay({ ...pay, transaction_id: e.target.value })} />
              <button className="btn btn-primary btn-sm w-100">Submit Payment</button>
            </form>)}
        </div>
        <div className="col-lg-4">
          <div className="section-label mb-2">Status Timeline (Trigger History)</div>
          {(o.history || []).map((h, i) => (
            <div key={i} className="timeline-item">
              <span className="badge bg-secondary me-2">{h.new_status}</span><span className="text-muted">{dt(h.changed_at)}</span>
              <div>{h.remark || '—'} {h.by && <i className="text-muted">(by {h.by})</i>}</div>
            </div>))}
        </div>
        <div className="col-lg-4">
          <div className="section-label mb-2">Deliverables &amp; Reports</div>
          {(o.deliverables || []).length === 0 && <div className="text-muted small">Nothing uploaded yet.</div>}
          {(o.deliverables || []).map((d) => (
            <a key={d.deliverable_id} href={d.file_url} target="_blank" rel="noreferrer" className="d-block border border-primary rounded p-2 mb-2 text-decoration-none">Download: {d.title}</a>))}
          {o.status === 'Completed' && <ReviewBox o={o} flash={flash} refresh={refresh} />}
        </div>
      </div>
    </div>
  );
}

function ReviewBox({ o, flash, refresh }) {
  const [f, setF] = useState({ rating: 5, comment: '' });
  const services = [...new Map((o.items || []).map((i) => [i.service_id, i.service_title])).entries()];
  const reviewed = new Set((o.reviews || []).map((r) => r.service_id));
  return services.map(([sid, title]) => reviewed.has(sid)
    ? <span key={sid} className="badge bg-success-subtle text-success-emphasis p-2 me-2">Review Submitted</span>
    : (
      <form key={sid} className="border rounded p-2 mt-2" onSubmit={async (e) => {
        e.preventDefault();
        try { await api('/api/reviews', 'POST', { order_id: o.order_id, service_id: sid, ...f }); flash('success', 'Thanks for your review!'); refresh(); }
        catch (x) { flash('danger', x.message); }
      }}>
        <div className="small fw-bold mb-1">Rate: {title}</div>
        <select className="form-select form-select-sm mb-2" value={f.rating} onChange={(e) => setF({ ...f, rating: e.target.value })}>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)} ({n})</option>)}
        </select>
        <textarea className="form-control form-control-sm mb-2" rows="2" placeholder="Write a comment…" value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} />
        <button className="btn btn-success btn-sm w-100">Submit Review</button>
      </form>));
}

/* ---------------- Notifications ---------------- */
function Notifications({ onRead }) {
  const [list, setList] = useState([]);
  const load = useCallback(async () => setList((await api('/api/notifications')).notifications), []);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="card-soft">
      <div className="d-flex justify-content-between align-items-center p-3 border-bottom">
        <b className="fs-5">Recent Notifications</b>
        <button className="btn btn-outline-primary btn-sm" onClick={async () => { await api('/api/notifications', 'POST'); await load(); onRead(); }}>Mark All as Read</button>
      </div>
      {list.length === 0 && <div className="p-3 text-muted">No notifications.</div>}
      {list.map((n) => (
        <div key={n.notification_id} className={`d-flex justify-content-between p-3 border-bottom ${n.is_read ? '' : 'bg-primary-subtle'}`}>
          <span>{n.message}</span><span className="text-muted small ms-3 text-nowrap">{dt(n.created_at)}</span>
        </div>))}
    </div>
  );
}

/* ---------------- Business profile ---------------- */
function Profile({ flash }) {
  const [p, setP] = useState(null);
  useEffect(() => { api('/api/profile').then((d) => setP(d.profile)); }, []);
  if (!p) return null;
  const set = (k) => (e) => setP({ ...p, [k]: e.target.value });
  return (
    <div className="card-soft p-4" style={{ maxWidth: 760 }}>
      <h5 className="fw-bold mb-3">Update Business Profile</h5>
      <form onSubmit={async (e) => {
        e.preventDefault();
        try { await api('/api/profile', 'PUT', p); flash('success', 'Profile updated.'); } catch (x) { flash('danger', x.message); }
      }}>
        <label className="form-label fw-semibold">Company / Shop Name</label>
        <input className="form-control mb-3" required value={p.company_name || ''} onChange={set('company_name')} />
        <label className="form-label fw-semibold">Business Type</label>
        <input className="form-control mb-3" value={p.business_type || ''} onChange={set('business_type')} />
        <label className="form-label fw-semibold">Address</label>
        <input className="form-control mb-3" value={p.address || ''} onChange={set('address')} />
        <label className="form-label fw-semibold">Website / Page URL</label>
        <input className="form-control mb-3" value={p.website_url || ''} onChange={set('website_url')} />
        <label className="form-label fw-semibold">Contact Phone</label>
        <input className="form-control mb-3" value={p.phone || ''} onChange={set('phone')} />
        <button className="btn btn-primary">Save Changes</button>
      </form>
    </div>
  );
}
