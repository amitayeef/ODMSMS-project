import { cookies } from 'next/headers';

const BACKEND = process.env.BACKEND_URL || 'http://localhost:4000';

// Server-side helper: calls the backend with the visitor's login cookie.
// Returns the JSON, or null if not logged in / not allowed / backend is down.
export async function serverFetch(path) {
  const token = cookies().get('token')?.value;
  if (!token) return null;
  try {
    const r = await fetch(BACKEND + path, { headers: { cookie: `token=${token}` }, cache: 'no-store' });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

export async function getUser() {
  const d = await serverFetch('/api/auth/me');
  return d ? d.user : null;
}
