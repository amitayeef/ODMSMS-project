const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const bad = (msg, status = 400) => { throw new HttpError(status, msg); };
const signToken = (payload) => jwt.sign(payload, SECRET, { expiresIn: '7d' });

function readUser(req) {
  const t = req.cookies && req.cookies.token;
  if (!t) return null;
  try { return jwt.verify(t, SECRET); } catch { return null; }
}

// Route guard. auth() = any logged-in user, auth('Admin') / auth('Client') = that role only.
const auth = (role) => (req, res, next) => {
  const u = readUser(req);
  if (!u) return next(new HttpError(401, 'Please log in'));
  if (role && u.role !== role) return next(new HttpError(403, 'Access denied'));
  req.user = u;
  next();
};

const setAuthCookie = (res, token) =>
  res.cookie('token', token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 3600 * 1000 });

// Lets async route handlers throw: errors go to the error middleware.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

// Central error handler: friendly messages for common Postgres errors.
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request body' });
  if (err.code === '23505') return res.status(409).json({ error: 'This value already exists (duplicate)' });
  if (err.code === '23503') return res.status(409).json({ error: 'Cannot complete: record is in use by other data' });
  if (err.code === '23514' || err.code === 'P0001') return res.status(400).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Server error' });
}

module.exports = { HttpError, bad, signToken, readUser, auth, setAuthCookie, wrap, errorHandler };
