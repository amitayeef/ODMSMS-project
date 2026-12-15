import { redirect, notFound } from 'next/navigation';
import { getUser, serverFetch } from '@/lib/server';
import PrintButton from '@/components/PrintButton';
import { taka } from '@/lib/client';

export const dynamic = 'force-dynamic';

export default async function Invoice({ params }) {
  const u = await getUser();
  if (!u) redirect('/login');
  const data = await serverFetch(`/api/orders/${Number(params.id)}/invoice`);
  if (!data) notFound();
  const { invoice: inv, items, payment: pay } = data;
  const subtotal = items.reduce((a, i) => a + Number(i.unit_price) * i.quantity, 0);

  return (
    <div className="container py-4" style={{ maxWidth: 780 }}>
      <div className="card-soft p-4">
        <div className="d-flex justify-content-between align-items-start mb-4">
          <div><h3 className="text-primary fw-bold mb-0">ODMSMS</h3><div className="text-muted small">Digital Marketing Services</div></div>
          <div className="text-end"><h4 className="mb-0">INVOICE</h4><div>{inv.invoice_number}</div>
            <div className="small text-muted">{new Date(inv.issued_at).toLocaleDateString('en-GB')}</div></div>
        </div>
        <div className="mb-4"><div className="section-label">Billed to</div>
          <div className="fw-bold">{inv.company_name || inv.full_name}</div><div>{inv.full_name} · {inv.email}</div><div>{inv.address}</div></div>
        <table className="table">
          <thead><tr><th>Service</th><th>Package</th><th className="text-end">Qty</th><th className="text-end">Unit</th><th className="text-end">Amount</th></tr></thead>
          <tbody>{items.map((i, k) => (
            <tr key={k}><td>{i.title}</td><td>{i.package_name}</td><td className="text-end">{i.quantity}</td>
              <td className="text-end">{taka(i.unit_price)}</td><td className="text-end">{taka(i.unit_price * i.quantity)}</td></tr>))}</tbody>
        </table>
        <div className="ms-auto" style={{ maxWidth: 280 }}>
          <div className="d-flex justify-content-between"><span>Subtotal</span><span>{taka(subtotal)}</span></div>
          {Number(inv.discount_amount) > 0 && <div className="d-flex justify-content-between text-success"><span>Discount ({inv.coupon_code})</span><span>-{taka(inv.discount_amount)}</span></div>}
          <div className="d-flex justify-content-between"><span>Tax</span><span>{taka(inv.tax_amount)}</span></div>
          <hr className="my-1" />
          <div className="d-flex justify-content-between fw-bold fs-5"><span>Total</span><span>{taka(inv.total_amount)}</span></div>
        </div>
        <div className="mt-3 small text-muted">
          Order #{inv.order_id} · Status: {inv.status} · Payment: {pay ? `${pay.payment_status} (${pay.method_name} ${pay.transaction_id})` : 'Not submitted'}
        </div>
      </div>
      <div className="text-center mt-3 no-print"><PrintButton /></div>
    </div>
  );
}
