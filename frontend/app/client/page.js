import { redirect } from 'next/navigation';
import { getUser } from '@/lib/server';
import ClientPortal from '@/components/ClientPortal';

export const dynamic = 'force-dynamic';

export default async function ClientPage() {
  const u = await getUser();
  if (!u) redirect('/login');
  if (u.role !== 'Client') redirect('/admin');
  return <ClientPortal user={{ name: u.name, company: u.company }} />;
}
