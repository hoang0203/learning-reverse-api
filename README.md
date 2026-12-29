# Reverse API Learning Demo

A local learning project for observing HTTP requests, recreating HMAC-signed
requests with Python, and then exploring a session-cookie flow.

## Requirements

- Node.js 18 or newer
- Python 3.10 or newer

## Configure the local demo secret

The server reads `REVERSE_API_SECRET` from the environment. Do not commit a
real secret. In PowerShell, set a local practice value before starting the
server:

```powershell
$env:REVERSE_API_SECRET = "your-local-demo-secret"
npm install
npm start
```

The server listens on http://localhost:8003. Keep this terminal open.

For the Python clients, create and activate a virtual environment in another
terminal, then install the dependency:

```powershell
py -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:REVERSE_API_SECRET = "your-local-demo-secret"
```

Use the same local value in both terminals.

## Easy-level: observe and reproduce HMAC requests

The easy-level branch walks through this flow:

1. Open the demo page and use DevTools **Network** to capture a successful
   `GET /api/secret-data` request.
2. Record its method, full URL, query string if any, request headers, body
   (GET has none here), status, and response. Initially, do not assume which
   headers can be omitted.
3. Compare two requests with the same inputs. Notice which changing headers
   affect the result and which do not.
4. Change only the timestamp, then only the shared secret, then the URL. Check
   how the signature and server response change.
5. Follow the request's **Initiator** and call stack in DevTools. Step through
   the client code to observe HMAC-SHA256 and how the output bytes become hex.
6. Recreate the captured GET signature locally with `check_signature.py`.
7. Send a fresh GET using `get_secret_data.py`, then a signed POST using
   `post_echo.py`. The POST body must match the JSON string used in the signing
   input.

Example:

```powershell
python check_signature.py
python get_secret_data.py
python post_echo.py
```

Set `REVERSE_API_SECRET` in the Python terminal first. The signature-check
script prompts for the timestamp and signature from the same captured request.

## Hard-level: session cookie and X-Bogus demo

The browser UI demonstrates a separate flow:

1. Enter the shared secret once. The server validates it and issues an
   `HttpOnly`, `SameSite=Strict` session cookie.
2. The browser requests a one-time nonce from `/api/session/challenge`.
3. It builds `X-Bogus` as a SHA-256 hash of the nonce, method, path, timestamp,
   and compact JSON body.
4. The server checks the session, timestamp, one-time nonce, and hash.

This custom `X-Bogus` is a public demo hash, not encryption and not a
third-party algorithm. The session cookie is the authenticated session; the
hash binds one request to its nonce. The login secret is visible in the
browser's own DevTools during the login request, but is not embedded in the
frontend bundle or sent with subsequent data requests.

Requests identified as Microsoft Edge by User-Agent or client hints receive
HTTP 403. User-Agent checks can be spoofed and are not a security boundary.
This project is for local learning, not production authentication.

## Python dependencies

Python clients use `httpx`; install it with `pip install -r requirements.txt`.
The HMAC helpers use Python's standard-library `hmac` and `hashlib`.
