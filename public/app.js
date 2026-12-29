const loginForm = document.querySelector('#login-form');
const loginSecretInput = document.querySelector('#login-secret');
const loginPanel = document.querySelector('#login-panel');
const demoPanel = document.querySelector('#demo-panel');
const loginStatus = document.querySelector('#login-status');
const requestForm = document.querySelector('#request-form');
const requestTypeInput = document.querySelector('#request-type');
const bodyField = document.querySelector('#body-field');
const bodyInput = document.querySelector('#body');
const statusElement = document.querySelector('#status');
const resultElement = document.querySelector('#result');
const responseElement = document.querySelector('#response');
const sendButton = document.querySelector('#send-button');

function showStatus(element, message, type) {
  element.textContent = message;
  element.className = `status ${type}`;
}

function showAuthenticated(authenticated) {
  loginPanel.hidden = authenticated;
  demoPanel.hidden = !authenticated;
  resultElement.hidden = true;
}

function updateBodyVisibility() {
  bodyField.hidden = requestTypeInput.value !== 'POST';
}

async function readResponse(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { error: text || 'Server returned an empty response.' };
  }
}

async function sha256Hex(value) {
  if (!window.crypto || !window.crypto.subtle) {
    throw new Error('Trình duyệt không hỗ trợ Web Crypto.');
  }

  const digest = await window.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginStatus.className = 'status';

  const secret = loginSecretInput.value;
  if (!secret) {
    showStatus(loginStatus, 'Vui lòng nhập shared secret.', 'error');
    return;
  }

  const loginButton = document.querySelector('#login-button');
  loginButton.disabled = true;

  try {
    const response = await fetch('/api/session/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret }),
    });
    const data = await readResponse(response);

    if (!response.ok) {
      showStatus(loginStatus, data && data.error ? data.error : `Đăng nhập thất bại (HTTP ${response.status}).`, 'error');
      return;
    }

    loginSecretInput.value = '';
    showAuthenticated(true);
    showStatus(statusElement, 'Đăng nhập thành công; session cookie đã được tạo.', 'success');
  } catch (error) {
    showStatus(loginStatus, `Không thể kết nối server: ${error.message}`, 'error');
  } finally {
    loginButton.disabled = false;
  }
});

document.querySelector('#logout-button').addEventListener('click', async () => {
  try {
    await fetch('/api/session/logout', {
      method: 'POST',
      credentials: 'same-origin',
    });
  } catch (error) {
    showStatus(statusElement, `Không thể đăng xuất: ${error.message}`, 'error');
    return;
  }

  showAuthenticated(false);
  showStatus(loginStatus, 'Đã đăng xuất.', 'success');
});

requestTypeInput.addEventListener('change', updateBodyVisibility);

requestForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  statusElement.className = 'status';
  resultElement.hidden = true;

  const method = requestTypeInput.value;
  const path = method === 'GET'
    ? '/api/session/secret-data'
    : '/api/session/echo-signed';
  let body;
  let bodyString = '';

  if (method === 'POST') {
    try {
      body = JSON.parse(bodyInput.value);
      bodyString = body && Object.keys(body).length ? JSON.stringify(body) : '';
    } catch (error) {
      showStatus(statusElement, `JSON body không hợp lệ: ${error.message}`, 'error');
      return;
    }
  }

  sendButton.disabled = true;
  sendButton.textContent = 'Đang tạo X-Bogus và gửi...';

  try {
    const challengeResponse = await fetch('/api/session/challenge', {
      credentials: 'same-origin',
    });
    const challenge = await readResponse(challengeResponse);
    if (!challengeResponse.ok) {
      showStatus(
        statusElement,
        challenge && challenge.error ? challenge.error : `Không lấy được challenge (HTTP ${challengeResponse.status}).`,
        'error',
      );
      if (challengeResponse.status === 401) showAuthenticated(false);
      return;
    }

    const timestamp = String(Date.now());
    const bogusMessage = [
      challenge.nonce,
      method,
      path,
      timestamp,
      bodyString,
    ].join('\n');
    const bogus = await sha256Hex(bogusMessage);

    const response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: {
        'X-Timestamp': timestamp,
        'X-Nonce': challenge.nonce,
        'X-Bogus': bogus,
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(method === 'POST' ? { body: bodyString } : {}),
    });

    const data = await readResponse(response);
    responseElement.textContent = JSON.stringify(data, null, 2);
    resultElement.hidden = false;

    if (!response.ok) {
      showStatus(
        statusElement,
        data && data.error ? `Server từ chối request: ${data.error}` : `Request thất bại (HTTP ${response.status}).`,
        'error',
      );
      if (response.status === 401 && data && data.error && data.error.startsWith('Session')) {
        showAuthenticated(false);
      }
      return;
    }

    showStatus(statusElement, `Request thành công (HTTP ${response.status}).`, 'success');
  } catch (error) {
    showStatus(statusElement, `Không thể tạo X-Bogus hoặc kết nối server: ${error.message}`, 'error');
  } finally {
    sendButton.disabled = false;
    sendButton.textContent = 'Gửi request';
  }
});

async function restoreSession() {
  try {
    const response = await fetch('/api/session/status', {
      credentials: 'same-origin',
    });
    const data = await readResponse(response);
    showAuthenticated(Boolean(response.ok && data && data.authenticated));
  } catch (error) {
    showStatus(loginStatus, `Không thể kiểm tra session: ${error.message}`, 'error');
  }
}

updateBodyVisibility();
restoreSession();
