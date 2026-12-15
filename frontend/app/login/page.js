'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const d = await api(mode === 'login' ? '/api/auth/login' : '/api/auth/register', 'POST', f);
      router.push(d.role === 'Admin' ? '/admin' : '/client');
      router.refresh();
    } catch (x) { setErr(x.message); setBusy(false); }
  }

  return (
    <div className="container py-5" style={{ maxWidth: 520 }}>
      <h2 className="text-center fw-bold text-primary mb-1">ODMSMS</h2>
      <p className="text-center text-muted mb-4">Online Digital Marketing Service Management System</p>
      <div className="card-soft p-4">
        <div className="btn-group w-100 mb-3">
          <button type="button" className={`btn ${mode === 'login' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setMode('login')}>Login</button>
          <button type="button" className={`btn ${mode === 'register' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setMode('register')}>Register as Client</button>
        </div>
        <form onSubmit={submit}>
          {mode === 'register' && (<>
            <label className="form-label">Full Name</label>
            <input className="form-control mb-2" required onChange={set('full_name')} />
            <label className="form-label">Phone</label>
            <input className="form-control mb-2" onChange={set('phone')} />
            <label className="form-label">Company / Shop Name</label>
            <input className="form-control mb-2" onChange={set('company_name')} />
            <label className="form-label">Business Type</label>
            <input className="form-control mb-2" placeholder="e.g. F-Commerce / Online Shop" onChange={set('business_type')} />
            <label className="form-label">Address</label>
            <input className="form-control mb-2" onChange={set('address')} />
            <label className="form-label">Website / Page URL</label>
            <input className="form-control mb-2" onChange={set('website_url')} />
          </>)}
          <label className="form-label">Email</label>
          <input type="email" className="form-control mb-2" required onChange={set('email')} />
          <label className="form-label">Password</label>
          <input type="password" className="form-control mb-3" required minLength={6} onChange={set('password')} />
          {err && <div className="alert alert-danger py-2">{err}</div>}
          <button className="btn btn-primary w-100" disabled={busy}>{mode === 'login' ? 'Login' : 'Create Account'}</button>
        </form>
        {mode === 'login' && (
          <div className="small text-muted mt-3">
            Demo — Admin: admin@odmsms.com / admin123<br />Client: rafiq@example.com / client123
          </div>
        )}
      </div>
    </div>
  );
}
