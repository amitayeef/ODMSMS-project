import { redirect } from 'next/navigation';
import { getUser } from '@/lib/server';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const u = await getUser();
  redirect(!u ? '/login' : u.role === 'Admin' ? '/admin' : '/client');
}
