/**
 * Demo client for the signed API.
 * Shows how to build the same signing string the server expects,
 * sign it with the shared secret, and attach the right headers.
 *
 * Run the server first (see ../server/server.js), then:
 *   node client.js
 */

const crypto = require('crypto');

const BASE_URL = 'http://localhost:8003';
const API_KEY_ID = 'demo-key-123';
const SHARED_SECRET = process.env.REVERSE_API_SECRET;
if (!SHARED_SECRET) {
  throw new Error('Set REVERSE_API_SECRET before running this client.');
}

function buildSigningString({ method, path, timestamp, body }) {
  const bodyString = body && Object.keys(body).length ? JSON.stringify(body) : '';
  return [method.toUpperCase(), path, timestamp, bodyString].join('\n');
}

function sign(secret, signingString) {
  return crypto.createHmac('sha256', secret).update(signingString).digest('hex');
}

async function signedRequest(method, path, body) {
  const timestamp = Date.now().toString();
  const signingString = buildSigningString({ method, path, timestamp, body });
  const signature = sign(SHARED_SECRET, signingString);

  const res = await fetch(BASE_URL + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key-Id': API_KEY_ID,
      'X-Timestamp': timestamp,
      'X-Signature': signature,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json();
  return { status: res.status, data };
}

async function main() {
  console.log('--- 1. Valid signed GET request ---');
  console.log(await signedRequest('GET', '/api/secret-data'));

  console.log('\n--- 2. Valid signed POST request with body ---');
  console.log(await signedRequest('POST', '/api/echo-signed', { hello: 'world', n: 7 }));

  console.log('\n--- 3. Tampered signature (should be rejected) ---');
  const timestamp = Date.now().toString();
  const badRes = await fetch(BASE_URL + '/api/secret-data', {
    headers: {
      'X-Api-Key-Id': API_KEY_ID,
      'X-Timestamp': timestamp,
      'X-Signature': 'not-a-real-signature',
    },
  });
  console.log({ status: badRes.status, data: await badRes.json() });

  console.log('\n--- 4. Replayed old timestamp (should be rejected) ---');
  const oldTimestamp = (Date.now() - 10 * 60 * 1000).toString(); // 10 min ago
  const oldSigningString = buildSigningString({ method: 'GET', path: '/api/secret-data', timestamp: oldTimestamp });
  const oldSignature = sign(SHARED_SECRET, oldSigningString);
  const oldRes = await fetch(BASE_URL + '/api/secret-data', {
    headers: {
      'X-Api-Key-Id': API_KEY_ID,
      'X-Timestamp': oldTimestamp,
      'X-Signature': oldSignature,
    },
  });
  console.log({ status: oldRes.status, data: await oldRes.json() });
}

main().catch((err) => {
  console.error('Client error (is the server running?):', err.message);
});
