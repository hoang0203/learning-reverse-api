const express = require('express');
const crypto = require('crypto');
const path = require('path');

const sharedSecret = process.env.REVERSE_API_SECRET;
if (!sharedSecret) {
  throw new Error('Set REVERSE_API_SECRET before starting the server.');
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const API_CLIENTS = {
  'demo-key-123': sharedSecret,
};

const MAX_TIMESTAMP_SKEW_MS = 5 * 60 * 1000;

function buildSigningString({ method, path: requestPath, timestamp, body }) {
  const bodyString = body && Object.keys(body).length ? JSON.stringify(body) : '';
  return [method.toUpperCase(), requestPath, timestamp, bodyString].join('\n');
}

function sign(secret, signingString) {
  return crypto.createHmac('sha256', secret).update(signingString).digest('hex');
}

function safeEqual(a, b) {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function verifySignature(req, res, next) {
  const apiKeyId = req.header('X-Api-Key-Id');
  const timestamp = req.header('X-Timestamp');
  const signature = req.header('X-Signature');

  if (!apiKeyId || !timestamp || !signature) {
    return res.status(401).json({ error: 'Missing authentication headers.' });
  }

  if (!Object.prototype.hasOwnProperty.call(API_CLIENTS, apiKeyId)) {
    return res.status(401).json({ error: 'Unknown API key id.' });
  }

  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > MAX_TIMESTAMP_SKEW_MS) {
    return res.status(401).json({ error: 'Timestamp outside allowed window.' });
  }

  const signingString = buildSigningString({
    method: req.method,
    path: req.originalUrl,
    timestamp,
    body: req.body,
  });
  const expectedSignature = sign(API_CLIENTS[apiKeyId], signingString);

  if (!safeEqual(expectedSignature, signature)) {
    return res.status(401).json({ error: 'Invalid signature.' });
  }

  req.apiClient = apiKeyId;
  next();
}

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/secret-data', verifySignature, (req, res) => {
  res.json({
    message: `Hello ${req.apiClient}, your signature was valid.`,
    data: {
      secretNumber: 42,
      servedAt: new Date().toISOString(),
    },
  });
});

app.post('/api/echo-signed', verifySignature, (req, res) => {
  res.json({
    message: 'Body signature verified.',
    youSent: req.body,
  });
});

const PORT = process.env.PORT || 8003;
app.listen(PORT, () => {
  console.log(`Signed API demo listening on http://localhost:${PORT}`);
});
