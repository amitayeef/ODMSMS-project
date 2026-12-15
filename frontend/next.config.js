// The browser only talks to the frontend (port 3000).
// Every /api/... request is forwarded to the backend (port 4000), so cookies stay same-origin.
const BACKEND = process.env.BACKEND_URL || 'http://localhost:4000';

/** @type {import('next').NextConfig} */
module.exports = {
  reactStrictMode: true,
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${BACKEND}/api/:path*` }];
  },
};
