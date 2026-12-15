export async function api(url, method = 'GET', body) {
  const r = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong');
  return d;
}

export const taka = (n) => '৳' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const dt = (v) =>
  v ? new Date(v).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }) : '';

export const STATUS_CLASS = {
  Pending: 'bg-warning text-dark', Confirmed: 'bg-info text-dark', 'In Progress': 'bg-primary',
  Completed: 'bg-success', Cancelled: 'bg-danger', Verified: 'bg-success', Failed: 'bg-danger',
  Active: 'bg-success', Inactive: 'bg-secondary', Suspended: 'bg-danger',
};
