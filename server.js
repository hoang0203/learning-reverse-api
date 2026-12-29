/**
 * Signed API Demo
 * -----------------
 * A minimal Express server showing how to protect an endpoint with
 * HMAC-SHA256 request signatures instead of (or in addition to) a plain
 * API key. This is the same basic idea used by AWS SigV4, Stripe webhooks,
 * and most "signed request" style APIs.
 *
 * How it works:
 *  1. The client and server share a secret key out of band (never sent
 *     over the wire).
 *  2. The client builds a "signing string" from the request (method, path,
 *     body, timestamp) and computes HMAC-SHA256(secret, signingString).
 *  3. The client sends the signature + timestamp + api key id as headers.
 *  4. The server rebuilds the same signing string on its side, computes
 *     its own HMAC, and compares it to the one the client sent using a
 *     constant-time comparison (to avoid timing attacks).
 *  5. The server also rejects requests whose timestamp is too old/new,
 *     to prevent replay attacks (someone capturing a valid request and
 *     resending it later).
 */

require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const path = require('path');

const app = express();
app.use(express.json());

function isEdgeRequest(req) {
  const userAgent = req.header('User-Agent') || '';
  const clientHints = req.header('Sec-CH-UA') || '';
  return /(?:Edg|EdgA|EdgiOS|Edge)\//i.test(userAgent)
    || /Microsoft Edge/i.test(clientHints);
}

app.use((req, res, next) => {
  if (!isEdgeRequest(req)) return next();

  if (req.path === '/') {
    return res.status(403).type('html').send(
      '<!doctype html><html lang="vi"><meta charset="utf-8"><title>Không được phép</title>'
      + '<h1>Không được phép sử dụng Microsoft Edge</h1>'
      + '<p>Hãy mở demo bằng một trình duyệt khác.</p></html>',
    );
  }

  return res.status(403).json({ error: 'Không được phép sử dụng Microsoft Edge.' });
});

app.use(express.static(path.join(__dirname, 'public')));

// --- "Database" of API clients and their secrets -----------------------
// In a real system these would be stored hashed/encrypted in a proper
// database, one secret per client, rotatable, revocable, etc.
const DEMO_SHARED_SECRET = process.env.REVERSE_API_SECRET;
if (!DEMO_SHARED_SECRET) {
  throw new Error('Set REVERSE_API_SECRET before starting the server.');
}

const API_CLIENTS = {
  'demo-key-123': DEMO_SHARED_SECRET,
};

// How much clock drift we tolerate between client and server (ms).
const MAX_TIMESTAMP_SKEW_MS = 5 * 60 * 1000; // 5 minutes

// --- Helpers -------------------------------------------------------------

/**
 * Builds the exact string that gets signed. Both client and server MUST
 * build this identically, or the signatures will never match.
 */
function buildSigningString({ method, path, timestamp, body }) {
  // Canonical, unambiguous representation: method + path + timestamp + body
  // joined by newlines. Sorting/normalizing the body matters in real
  // systems (here we just stringify the parsed JSON body back out).
  const bodyString = body && Object.keys(body).length ? JSON.stringify(body) : '';
  return [method.toUpperCase(), path, timestamp, bodyString].join('\n');
}

function sign(secret, signingString) {
  return crypto.createHmac('sha256', secret).update(signingString).digest('hex');
}

/** Constant-time string comparison to avoid leaking info via timing. */
function safeEqual(a, b) {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// --- Middleware: verify the signature on every request to /api/* --------
function verifySignature(req, res, next) {
  const apiKeyId = req.header('X-Api-Key-Id');
  const timestamp = req.header('X-Timestamp');
  const signature = req.header('X-Signature');

  if (!apiKeyId || !timestamp || !signature) {
    return res.status(401).json({ error: 'Missing auth headers (X-Api-Key-Id, X-Timestamp, X-Signature)' });
  }

  if (!Object.prototype.hasOwnProperty.call(API_CLIENTS, apiKeyId)) {
    return res.status(401).json({ error: 'Unknown API key id' });
  }
  const secret = API_CLIENTS[apiKeyId];

  // Reject stale or future-dated requests (replay protection).
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > MAX_TIMESTAMP_SKEW_MS) {
    return res.status(401).json({ error: 'Timestamp outside allowed window' });
  }

  const signingString = buildSigningString({
    method: req.method,
    path: req.originalUrl,
    timestamp,
    body: req.body,
  });

  const expectedSignature = sign(secret, signingString);

  if (!safeEqual(expectedSignature, signature)) {
    return res.status(401).json({ error: 'Invalid signature' });
  }

  // Signature is valid: attach identity info and continue.
  req.apiClient = apiKeyId;
  next();
}

// --- Cookie session + one-time X-Bogus demo flow -----------------------
const SESSION_COOKIE = 'reverse_api_session';
const SESSION_TTL_MS = 15 * 60 * 1000;
const CHALLENGE_TTL_MS = 60 * 1000;
const sessions = new Map();

function getCookie(req, name) {
  const cookieHeader = req.header('Cookie') || '';
  const prefix = `${name}=`;
  const entry = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return entry ? entry.slice(prefix.length) : '';
}

function getSession(req) {
  const sessionId = getCookie(req, SESSION_COOKIE);
  const session = sessions.get(sessionId);
  if (!session) return null;

  if (session.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }

  return { sessionId, session };
}

function setSessionCookie(res, sessionId) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(sessionId)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_MS / 1000}${secure}`,
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`,
  );
}

function requireSession(req, res, next) {
  const found = getSession(req);
  if (!found) {
    return res.status(401).json({ error: 'Session không hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại.' });
  }

  req.demoSessionId = found.sessionId;
  req.demoSession = found.session;
  next();
}

function buildBogusMessage({ nonce, method, path, timestamp, body }) {
  const bodyString = body && Object.keys(body).length ? JSON.stringify(body) : '';
  return [nonce, method.toUpperCase(), path, timestamp, bodyString].join('\n');
}

function verifyBogus(req, res, next) {
  const timestamp = req.header('X-Timestamp');
  const nonce = req.header('X-Nonce');
  const bogus = req.header('X-Bogus');

  if (!timestamp || !nonce || !bogus) {
    return res.status(401).json({ error: 'Thiếu X-Timestamp, X-Nonce hoặc X-Bogus.' });
  }

  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > MAX_TIMESTAMP_SKEW_MS) {
    return res.status(401).json({ error: 'Timestamp outside allowed window' });
  }

  const challenge = req.demoSession.challenge;
  if (!challenge || challenge.expiresAt <= Date.now() || !safeEqual(challenge.nonce, nonce)) {
    req.demoSession.challenge = null;
    return res.status(401).json({ error: 'Nonce không hợp lệ, đã dùng hoặc hết hạn. Hãy lấy challenge mới.' });
  }

  req.demoSession.challenge = null;
  const message = buildBogusMessage({
    nonce,
    method: req.method,
    path: req.originalUrl,
    timestamp,
    body: req.body,
  });
  const expectedBogus = crypto.createHash('sha256').update(message).digest('hex');

  if (!safeEqual(expectedBogus, bogus)) {
    return res.status(401).json({ error: 'X-Bogus không hợp lệ.' });
  }

  next();
}

// --- Routes ---------------------------------------------------------------

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.post('/api/session/login', (req, res) => {
  const submittedSecret = req.body && req.body.secret;
  const demoSecret = API_CLIENTS['demo-key-123'];

  if (typeof submittedSecret !== 'string' || !safeEqual(submittedSecret, demoSecret)) {
    return res.status(401).json({ error: 'Shared secret không đúng.' });
  }

  const now = Date.now();
  for (const [sessionId, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(sessionId);
  }

  const sessionId = crypto.randomBytes(32).toString('hex');
  sessions.set(sessionId, {
    expiresAt: now + SESSION_TTL_MS,
    challenge: null,
  });
  setSessionCookie(res, sessionId);

  return res.json({ message: 'Đăng nhập thành công.' });
});

app.get('/api/session/status', (req, res) => {
  res.json({ authenticated: Boolean(getSession(req)) });
});

app.post('/api/session/logout', (req, res) => {
  const found = getSession(req);
  if (found) sessions.delete(found.sessionId);
  clearSessionCookie(res);
  res.json({ message: 'Đã đăng xuất.' });
});

app.get('/api/session/challenge', requireSession, (req, res) => {
  res.set('Cache-Control', 'no-store');
  const nonce = crypto.randomBytes(16).toString('hex');
  req.demoSession.challenge = {
    nonce,
    expiresAt: Date.now() + CHALLENGE_TTL_MS,
  };
  res.json({ nonce, expiresInSeconds: CHALLENGE_TTL_MS / 1000 });
});

app.get('/api/session/secret-data', requireSession, verifyBogus, (req, res) => {
  res.json({
    message: 'Session and X-Bogus verified.',
    data: {
      secretNumber: 42,
      servedAt: new Date().toISOString(),
    },
  });
});

app.post('/api/session/echo-signed', requireSession, verifyBogus, (req, res) => {
  res.json({
    message: 'Session and X-Bogus verified.',
    youSent: req.body,
  });
});

// Protected route: only returns data if the signature checks out.
app.get('/api/secret-data', verifySignature, (req, res) => {
  res.json({
    message: `Hello ${req.apiClient}, your signature was valid.`,
    data: {
      secretNumber: 42,
      servedAt: new Date().toISOString(),
    },
  });
});

// Protected route that also signs over a request body (POST).
app.post('/api/echo-signed', verifySignature, (req, res) => {
  res.json({
    message: 'Body signature verified',
    youSent: req.body,
  });
});

const PORT = process.env.PORT || 8003;
app.listen(PORT, () => {
  console.log(`Signed API demo listening on http://localhost:${PORT}`);
});
