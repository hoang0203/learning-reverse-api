const form = document.querySelector('#request-form');
const apiKeyIdInput = document.querySelector('#api-key-id');
const secretInput = document.querySelector('#secret');
const requestTypeInput = document.querySelector('#request-type');
const timestampInput = document.querySelector('#timestamp');
const bodyField = document.querySelector('#body-field');
const bodyInput = document.querySelector('#body');
const statusElement = document.querySelector('#status');
const resultElement = document.querySelector('#result');
const sendButton = document.querySelector('#send-button');

function showStatus(message, type) {
  statusElement.textContent = message;
  statusElement.className = `status ${type}`;
}

function updateBodyVisibility() {
  bodyField.hidden = requestTypeInput.value !== 'POST';
}

function buildSigningString(method, path, timestamp, body) {
  const bodyString = body && Object.keys(body).length ? JSON.stringify(body) : '';
  return [method.toUpperCase(), path, timestamp, bodyString].join('\n');
}

async function sign(secret, signingString) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const bytes = await crypto.subtle.sign('HMAC', key, encoder.encode(signingString));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

requestTypeInput.addEventListener('change', updateBodyVisibility);

document.querySelector('#refresh-timestamp').addEventListener('click', () => {
  timestampInput.value = String(Date.now());
});

document.querySelector('#expired-timestamp').addEventListener('click', () => {
  timestampInput.value = String(Date.now() - 10 * 60 * 1000);
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  statusElement.className = 'status';
  resultElement.hidden = true;

  const apiKeyId = apiKeyIdInput.value.trim();
  const secret = secretInput.value;
  const timestamp = timestampInput.value.trim();
  const method = requestTypeInput.value;
  const path = method === 'GET' ? '/api/secret-data' : '/api/echo-signed';

  if (!apiKeyId || !secret || !timestamp) {
    showStatus('Vui lòng nhập API key ID, shared secret và timestamp.', 'error');
    return;
  }
  if (!/^\d+$/.test(timestamp)) {
    showStatus('Timestamp phải là số milliseconds hợp lệ.', 'error');
    return;
  }

  let body;
  if (method === 'POST') {
    try {
      body = JSON.parse(bodyInput.value);
    } catch (error) {
      showStatus(`JSON body không hợp lệ: ${error.message}`, 'error');
      return;
    }
  }

  const signingString = buildSigningString(method, path, timestamp, body);
  sendButton.disabled = true;

  try {
    const signature = await sign(secret, signingString);
    document.querySelector('#signing-string').textContent = signingString;
    document.querySelector('#signature').textContent = signature;

    const response = await fetch(path, {
      method,
      headers: {
        'X-Api-Key-Id': apiKeyId,
        'X-Timestamp': timestamp,
        'X-Signature': signature,
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(method === 'POST' ? { body: JSON.stringify(body) } : {}),
    });

    const text = await response.text();
    let data;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { error: text || 'Server returned an empty response.' };
    }

    document.querySelector('#response').textContent = JSON.stringify(data, null, 2);
    resultElement.hidden = false;

    if (!response.ok) {
      showStatus(
        data && data.error ? `Server từ chối request: ${data.error}` : `HTTP ${response.status}`,
        'error',
      );
      return;
    }

    showStatus(`Request thành công (HTTP ${response.status}).`, 'success');
  } catch (error) {
    showStatus(`Không thể tạo signature hoặc kết nối server: ${error.message}`, 'error');
  } finally {
    sendButton.disabled = false;
  }
});

timestampInput.value = String(Date.now());
updateBodyVisibility();
