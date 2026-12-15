'use client';
import { useEffect, useState, useCallback } from 'react';
import { api, taka, dt, STATUS_CLASS } from '@/lib/client';
import { Topbar } from './ClientPortal';

const TABS = [
  ['dash', 'Dashboard'], ['orders', 'Orders'], ['payments', 'Payments'], ['services', 'Services'],
  ['coupons', 'Coupons'], ['clients', 'Clients'], ['reviews', 'Reviews'], ['audit', 'Audit Log'],
];

export default function AdminPanel({ user }) {
  const [tab, setTab] = useState('dash');
  const [toast, setToast] = useState(null);
  const flash = (type, msg) => { setToast({ type, msg }); setTimeout(() => setToast(null), 4000); };
  return (
    <>
      <Topbar admin title="ODMSMS Admin Dashboard" welcome={<>Welcome, <b>{user.name}</b></>} />
      <div className="container pb-5">
        <div className="nav-tabs-card mb-3 d-flex flex-wrap gap-1">
          {TABS.map(([id, label]) => (
            <button key={id} className={`btn ${tab === id ? 'btn-dark' : 'btn-link text-decoration-none text-dark'}`} onClick={() => setTab(id)}>{label}</button>))}
        </div>
        {toast && <div className={`alert alert-${toast.type} py-2`}>{toast.msg}</div>}
        {tab === 'dash' && <Dashboard />}
        {tab === 'orders' && <Orders flash={flash} />}
        {tab === 'payments' && <Payments flash={flash} />}
        {tab === 'services' && <Services flash={flash} />}
        {tab === 'coupons' && <Coupons flash={flash} />}
        {tab === 'clients' && <Clients flash={flash} />}
        {tab === 'reviews' && <Reviews />}
        {tab === 'audit' && <Audit />}
      </div>
    </>
  );
}

function useLoad(url, key) {
  const [data, setData] = useState(null);
  const load = useCallback(() => api(url).then((d) => setData(d[key])), [url, key]);
  useEffect(() => { load(); }, [load]);
  return [data, load];
}

/* ---------- Dashboard ---------- */
function Dashboard() {
  const [d, setD] = useState(null);
  useEffect(() => { api('/api/admin/stats').then(setD); }, []);
  if (!d) return null;
  const s = d.summary;
  const max = Math.max(1, ...d.monthly.map((m) => Number(m.order_value)));
  const Stat = ({ label, value, cls }) => (
    <div className="col-6 col-lg"><div className="card-soft p-3 h-100"><div className="text-muted small">{label}</div><div className={`fs-4 fw-bold ${cls || ''}`}>{value}</div></div></div>);
  return (
    <>
      <div className="row g-3 mb-3">
        <Stat label="Total Revenue (verified)" value={taka(s.total_revenue)} cls="text-success" />
        <Stat label="Total Orders" value={s.total_orders} />
        <Stat label="Active Orders" value={s.active_orders} cls="text-primary" />
        <Stat label="Pending Payments" value={s.pending_payments} cls="text-warning" />
        <Stat label="Clients" value={s.total_clients} />
      </div>
      <div className="row g-3">
        <div className="col-lg-6"><div className="card-soft p-3 h-100">
          <div className="section-label mb-2">Top Services (by revenue)</div>
          <table className="table table-sm mb-0"><thead><tr><th>Service</th><th className="text-end">Orders</th><th className="text-end">Revenue</th></tr></thead>
            <tbody>{d.top.map((t) => <tr key={t.service_id}><td>{t.title}</td><td className="text-end">{t.orders_count}</td><td className="text-end">{taka(t.revenue)}</td></tr>)}
              {!d.top.length && <tr><td colSpan="3" className="text-muted">No data yet.</td></tr>}</tbody></table>
        </div></div>
        <div className="col-lg-6"><div className="card-soft p-3 h-100">
          <div className="section-label mb-2">Monthly Orders</div>
          {d.monthly.map((m) => (
            <div key={m.label} className="mb-2">
              <div className="d-flex justify-content-between small"><span>{m.label}</span><span>{m.orders_count} orders · {taka(m.order_value)}</span></div>
              <div className="progress" style={{ height: 10 }}><div className="progress-bar" style={{ width: `${(Number(m.order_value) / max) * 100}%` }} /></div>
            </div>))}
          {!d.monthly.length && <div className="text-muted">No data yet.</div>}
        </div></div>
      </div>
    </>
  );
}

/* ---------- Orders ---------- */
const NEXT = { Pending: ['Cancelled'], Confirmed: ['In Progress', 'Cancelled'], 'In Progress': ['Completed', 'Cancelled'] };

function Orders({ flash }) {
  const [orders, load] = useLoad('/api/orders', 'orders');
  const [open, setOpen] = useState(null);
  const [up, setUp] = useState({ title: '', file_url: '' });
  if (!orders) return null;

  async function setStatus(o, status) {
    const remark = status === 'Cancelled' ? prompt('Reason for cancelling (optional):') ?? null : prompt(`Remark for "${status}" (optional):`);
    if (remark === null) return;
    try { await api(`/api/orders/${o.order_id}/status`, 'POST', { status, remark }); flash('success', `Order #${o.order_id} → ${status}`); load(); }
    catch (e) { flash('danger', e.message); }
  }
  async function upload(o, e) {
    e.preventDefault();
    try { await api(`/api/orders/${o.order_id}/deliverables`, 'POST', up); setUp({ title: '', file_url: '' }); flash('success', 'Deliverable uploaded'); load(); }
    catch (x) { flash('danger', x.message); }
  }

  return (
    <div className="card-soft p-3 table-responsive">
      <table className="table align-middle mb-0">
        <thead><tr><th>#</th><th>Client</th><th>Services</th><th className="text-end">Net</th><th>Status</th><th>Payment</th><th /></tr></thead>
        <tbody>{orders.map((o) => {
          const lp = (o.payments || []).slice(-1)[0];
          return (<>
            <tr key={o.order_id}>
              <td>{o.order_id}</td><td>{o.company_name || o.client_name}<div className="small text-muted">{dt(o.order_date)}</div></td>
              <td>{(o.items || []).map((i) => `${i.service_title} (${i.package_name})`).join(', ')}</td>
              <td className="text-end">{taka(o.total_amount)}</td>
              <td><span className={`badge ${STATUS_CLASS[o.status]}`}>{o.status}</span></td>
              <td>{lp ? <span className={`badge ${STATUS_CLASS[lp.status]}`}>{lp.status}</span> : <span className="text-muted small">none</span>}</td>
              <td className="text-end"><button className="btn btn-sm btn-outline-dark" onClick={() => setOpen(open === o.order_id ? null : o.order_id)}>{open === o.order_id ? 'Close' : 'Manage'}</button></td>
            </tr>
            {open === o.order_id && (
              <tr key={`${o.order_id}d`}><td colSpan="7" className="bg-light">
                <div className="row g-3">
                  <div className="col-lg-4">
                    <div className="section-label mb-2">Change Status</div>
                    {o.status === 'Pending' && <div className="small text-muted mb-2">Verify the payment (Payments tab) to confirm this order.</div>}
                    <div className="d-flex flex-wrap gap-2">
                      {(NEXT[o.status] || []).map((s) => <button key={s} className={`btn btn-sm ${s === 'Cancelled' ? 'btn-outline-danger' : 'btn-primary'}`} onClick={() => setStatus(o, s)}>{s}</button>)}
                      {!NEXT[o.status] && <span className="text-muted small">No further changes.</span>}
                    </div>
                    {o.items?.map((i) => i.notes && <div key={i.item_id} className="small mt-2"><b>Requirements:</b> {i.notes}</div>)}
                  </div>
                  <div className="col-lg-4">
                    <div className="section-label mb-2">Status History</div>
                    {(o.history || []).map((h, i) => <div key={i} className="timeline-item small"><span className="badge bg-secondary me-1">{h.new_status}</span>{dt(h.changed_at)} — {h.remark || '—'} {h.by && <i className="text-muted">({h.by})</i>}</div>)}
                  </div>
                  <div className="col-lg-4">
                    <div className="section-label mb-2">Deliverables</div>
                    {(o.deliverables || []).map((d) => <a key={d.deliverable_id} className="d-block small" href={d.file_url} target="_blank" rel="noreferrer">{d.title}</a>)}
                    {['Confirmed', 'In Progress', 'Completed'].includes(o.status) && (
                      <form className="mt-2" onSubmit={(e) => upload(o, e)}>
                        <input className="form-control form-control-sm mb-1" placeholder="Report / file title" required value={up.title} onChange={(e) => setUp({ ...up, title: e.target.value })} />
                        <input className="form-control form-control-sm mb-1" placeholder="File / link URL" required value={up.file_url} onChange={(e) => setUp({ ...up, file_url: e.target.value })} />
                        <button className="btn btn-sm btn-success">Upload</button>
                      </form>)}
                    {o.invoice_number && <a className="d-block small mt-2" target="_blank" href={`/invoice/${o.order_id}`}>Invoice {o.invoice_number}</a>}
                  </div>
                </div>
              </td></tr>)}
          </>);
        })}</tbody>
      </table>
      {!orders.length && <div className="text-muted p-2">No orders yet.</div>}
    </div>
  );
}

/* ---------- Payments ---------- */
function Payments({ flash }) {
  const [list, load] = useLoad('/api/payments', 'payments');
  if (!list) return null;
  async function act(p, approve) {
    if (!confirm(approve ? `Verify payment ${p.transaction_id}?` : `Reject payment ${p.transaction_id}?`)) return;
    try { await api('/api/payments', 'POST', { payment_id: p.payment_id, approve }); flash('success', approve ? 'Payment verified, order confirmed' : 'Payment marked failed, client notified'); load(); }
    catch (e) { flash('danger', e.message); }
  }
  return (
    <div className="card-soft p-3 table-responsive">
      <table className="table align-middle mb-0">
        <thead><tr><th>Order</th><th>Client</th><th>Method</th><th>TrxID</th><th className="text-end">Amount</th><th>Status</th><th>Paid</th><th /></tr></thead>
        <tbody>{list.map((p) => (
          <tr key={p.payment_id}><td>#{p.order_id}</td><td>{p.company_name || p.client_name}</td><td>{p.method_name}</td><td><code>{p.transaction_id}</code></td>
            <td className="text-end">{taka(p.amount)}</td><td><span className={`badge ${STATUS_CLASS[p.payment_status]}`}>{p.payment_status}</span></td><td className="small">{dt(p.paid_at)}</td>
            <td className="text-end text-nowrap">{p.payment_status === 'Pending' && (<>
              <button className="btn btn-sm btn-success me-1" onClick={() => act(p, true)}>Verify</button>
              <button className="btn btn-sm btn-outline-danger" onClick={() => act(p, false)}>Reject</button></>)}</td></tr>))}
        </tbody>
      </table>
      {!list.length && <div className="text-muted p-2">No payments yet.</div>}
    </div>
  );
}

/* ---------- Services ---------- */
const TIERS = ['Basic', 'Standard', 'Premium'];
const emptySvc = () => ({ title: '', description: '', category_id: '', status: 'Active',
  packages: TIERS.map((t) => ({ package_name: t, price: '', duration_days: '', features: '' })) });

function Services({ flash }) {
  const [list, load] = useLoad('/api/admin/services', 'services');
  const [cats, setCats] = useState([]);
  const [form, setForm] = useState(null); // null | {id?, ...}
  useEffect(() => { api('/api/services').then((d) => setCats(d.categories)); }, []);
  if (!list) return null;

  function edit(s) {
    const f = emptySvc();
    f.id = s.service_id; f.title = s.title; f.description = s.description || ''; f.category_id = s.category_id; f.status = s.status;
    (s.packages || []).forEach((p) => { const t = f.packages.find((x) => x.package_name === p.package_name); if (t) Object.assign(t, { price: p.price, duration_days: p.duration_days, features: p.features || '' }); });
    setForm(f);
  }
  async function save(e) {
    e.preventDefault();
    try {
      if (form.id) await api(`/api/admin/services/${form.id}`, 'PUT', form); else await api('/api/admin/services', 'POST', form);
      flash('success', 'Service saved'); setForm(null); load();
    } catch (x) { flash('danger', x.message); }
  }
  async function del(s) {
    if (!confirm(`Delete "${s.title}"? (If it has orders it will only be deactivated.)`)) return;
    try { const d = await api(`/api/admin/services/${s.service_id}`, 'DELETE'); flash('success', d.deactivated ? 'Service has orders, so it was deactivated' : 'Service deleted'); load(); }
    catch (x) { flash('danger', x.message); }
  }
  const setPkg = (i, k, v) => setForm({ ...form, packages: form.packages.map((p, j) => (j === i ? { ...p, [k]: v } : p)) });

  return (
    <>
      <div className="mb-3"><button className="btn btn-dark" onClick={() => setForm(emptySvc())}>+ Add Service</button></div>
      {form && (
        <form className="card-soft p-3 mb-3" onSubmit={save}>
          <h5 className="fw-bold">{form.id ? 'Edit Service' : 'New Service'}</h5>
          <div className="row g-2 mb-2">
            <div className="col-md-5"><input className="form-control" placeholder="Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="col-md-4"><select className="form-select" required value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
              <option value="">Category…</option>{cats.map((c) => <option key={c.category_id} value={c.category_id}>{c.category_name}</option>)}</select></div>
            <div className="col-md-3"><select className="form-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option>Active</option><option>Inactive</option></select></div>
          </div>
          <textarea className="form-control mb-2" rows="2" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="section-label mb-1">Packages (leave price empty to skip a tier)</div>
          {form.packages.map((p, i) => (
            <div key={p.package_name} className="row g-2 mb-1">
              <div className="col-md-2"><span className="badge bg-dark">{p.package_name}</span></div>
              <div className="col-md-2"><input type="number" min="0" className="form-control form-control-sm" placeholder="Price" value={p.price} onChange={(e) => setPkg(i, 'price', e.target.value)} /></div>
              <div className="col-md-2"><input type="number" min="1" className="form-control form-control-sm" placeholder="Days" value={p.duration_days} onChange={(e) => setPkg(i, 'duration_days', e.target.value)} /></div>
              <div className="col-md-6"><input className="form-control form-control-sm" placeholder="Features" value={p.features} onChange={(e) => setPkg(i, 'features', e.target.value)} /></div>
            </div>))}
          <div className="mt-2 d-flex gap-2"><button className="btn btn-primary">Save</button><button type="button" className="btn btn-light" onClick={() => setForm(null)}>Cancel</button></div>
        </form>)}
      <div className="card-soft p-3 table-responsive">
        <table className="table align-middle mb-0">
          <thead><tr><th>Service</th><th>Category</th><th>Packages</th><th>Status</th><th /></tr></thead>
          <tbody>{list.map((s) => (
            <tr key={s.service_id}><td className="fw-semibold">{s.title}</td><td>{s.category_name}</td>
              <td className="small">{(s.packages || []).map((p) => `${p.package_name} ${taka(p.price)}`).join(' · ')}</td>
              <td><span className={`badge ${STATUS_CLASS[s.status]}`}>{s.status}</span></td>
              <td className="text-end text-nowrap"><button className="btn btn-sm btn-outline-primary me-1" onClick={() => edit(s)}>Edit</button>
                <button className="btn btn-sm btn-outline-danger" onClick={() => del(s)}>Delete</button></td></tr>))}</tbody>
        </table>
      </div>
    </>
  );
}

/* ---------- Coupons ---------- */
function Coupons({ flash }) {
  const [list, load] = useLoad('/api/admin/coupons', 'coupons');
  const [f, setF] = useState({ code: '', discount_type: 'Percentage', discount_value: '', expiry_date: '', usage_limit: '' });
  if (!list) return null;
  async function add(e) {
    e.preventDefault();
    try { await api('/api/admin/coupons', 'POST', f); setF({ ...f, code: '', discount_value: '', expiry_date: '', usage_limit: '' }); flash('success', 'Coupon created'); load(); }
    catch (x) { flash('danger', x.message); }
  }
  return (
    <>
      <form className="card-soft p-3 mb-3 row g-2 align-items-end" onSubmit={add}>
        <div className="col-md-2"><label className="form-label small mb-0">Code</label><input className="form-control" required value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></div>
        <div className="col-md-2"><label className="form-label small mb-0">Type</label><select className="form-select" value={f.discount_type} onChange={(e) => setF({ ...f, discount_type: e.target.value })}><option>Percentage</option><option>Fixed</option></select></div>
        <div className="col-md-2"><label className="form-label small mb-0">Value</label><input type="number" min="1" className="form-control" required value={f.discount_value} onChange={(e) => setF({ ...f, discount_value: e.target.value })} /></div>
        <div className="col-md-2"><label className="form-label small mb-0">Expiry</label><input type="date" className="form-control" value={f.expiry_date} onChange={(e) => setF({ ...f, expiry_date: e.target.value })} /></div>
        <div className="col-md-2"><label className="form-label small mb-0">Usage limit</label><input type="number" min="1" className="form-control" value={f.usage_limit} onChange={(e) => setF({ ...f, usage_limit: e.target.value })} /></div>
        <div className="col-md-2"><button className="btn btn-dark w-100">Add Coupon</button></div>
      </form>
      <div className="card-soft p-3 table-responsive">
        <table className="table align-middle mb-0">
          <thead><tr><th>Code</th><th>Discount</th><th>Expiry</th><th>Used</th><th>Status</th><th /></tr></thead>
          <tbody>{list.map((c) => (
            <tr key={c.coupon_id}><td><code>{c.code}</code></td>
              <td>{c.discount_type === 'Percentage' ? `${Number(c.discount_value)}%` : taka(c.discount_value)}</td>
              <td>{c.expiry_date ? new Date(c.expiry_date).toLocaleDateString('en-GB') : '—'}</td>
              <td>{c.used_count}{c.usage_limit ? ` / ${c.usage_limit}` : ''}</td>
              <td><span className={`badge ${c.is_active ? 'bg-success' : 'bg-secondary'}`}>{c.is_active ? 'Active' : 'Disabled'}</span></td>
              <td className="text-end"><button className="btn btn-sm btn-outline-dark" onClick={async () => { await api('/api/admin/coupons', 'PATCH', { coupon_id: c.coupon_id, is_active: !c.is_active }); load(); }}>{c.is_active ? 'Disable' : 'Enable'}</button></td></tr>))}</tbody>
        </table>
      </div>
    </>
  );
}

/* ---------- Clients ---------- */
function Clients({ flash }) {
  const [list, load] = useLoad('/api/admin/clients', 'clients');
  if (!list) return null;
  return (
    <div className="card-soft p-3 table-responsive">
      <table className="table align-middle mb-0">
        <thead><tr><th>Name</th><th>Company</th><th>Email</th><th>Phone</th><th>Orders</th><th>Status</th><th /></tr></thead>
        <tbody>{list.map((c) => (
          <tr key={c.user_id}><td>{c.full_name}</td><td>{c.company_name}<div className="small text-muted">{c.business_type}</div></td><td>{c.email}</td><td>{c.phone}</td><td>{c.orders_count}</td>
            <td><span className={`badge ${STATUS_CLASS[c.status]}`}>{c.status}</span></td>
            <td className="text-end"><button className={`btn btn-sm ${c.status === 'Active' ? 'btn-outline-danger' : 'btn-outline-success'}`}
              onClick={async () => { await api('/api/admin/clients', 'PATCH', { user_id: c.user_id, status: c.status === 'Active' ? 'Suspended' : 'Active' }); flash('success', 'Account status updated'); load(); }}>
              {c.status === 'Active' ? 'Suspend' : 'Activate'}</button></td></tr>))}</tbody>
      </table>
    </div>
  );
}

/* ---------- Reviews & audit ---------- */
function Reviews() {
  const [list] = useLoad('/api/admin/reviews', 'reviews');
  if (!list) return null;
  return (
    <div className="card-soft p-3 table-responsive">
      <table className="table mb-0"><thead><tr><th>Service</th><th>Client</th><th>Rating</th><th>Comment</th><th>Date</th></tr></thead>
        <tbody>{list.map((r) => <tr key={r.review_id}><td>{r.service_title}<div className="small text-muted">Order #{r.order_id}</div></td><td>{r.company_name || r.client_name}</td>
          <td className="star">{'★'.repeat(r.rating)}<span className="text-muted">{'★'.repeat(5 - r.rating)}</span></td><td>{r.comment}</td><td className="small">{dt(r.created_at)}</td></tr>)}</tbody></table>
      {!list.length && <div className="text-muted p-2">No reviews yet.</div>}
    </div>
  );
}

function Audit() {
  const [list] = useLoad('/api/admin/audit', 'audit');
  if (!list) return null;
  return (
    <div className="card-soft p-3 table-responsive">
      <table className="table table-sm mb-0"><thead><tr><th>#</th><th>Time</th><th>User</th><th>Action</th><th>Table</th><th>Record</th></tr></thead>
        <tbody>{list.map((a) => <tr key={a.audit_id}><td>{a.audit_id}</td><td>{dt(a.created_at)}</td><td>{a.full_name || 'system'}</td>
          <td><span className={`badge ${a.action === 'DELETE' ? 'bg-danger' : a.action === 'INSERT' ? 'bg-success' : 'bg-warning text-dark'}`}>{a.action}</span></td><td>{a.table_name}</td><td>{a.record_id}</td></tr>)}</tbody></table>
    </div>
  );
}
