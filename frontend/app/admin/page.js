import { redirect } from 'next/navigation';
import { getUser } from '@/lib/server';
import AdminPanel from '@/components/AdminPanel';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const u = await getUser();
  if (!u) redirect('/login');
  if (u.role !== 'Admin') redirect('/client');
  return <AdminPanel user={{ name: u.name }} />;
}
