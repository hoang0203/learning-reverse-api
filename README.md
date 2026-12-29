# Easy-level: Reverse API learning demo

A local demo for observing browser requests and reproducing them with Python
and `httpx`.

## Requirements and setup

- Node.js 18 or newer
- Python 3.10 or newer

Install the Node dependency and set a local practice secret in the server
terminal:

```powershell
npm install
$env:REVERSE_API_SECRET = "your-local-demo-secret"
npm start
```

Open http://localhost:8003. The server and browser form must use the same
secret. The secret is intentionally entered in the local browser demo; do not
use a real credential or send it to a third-party site.

Set up the Python client in another terminal:

```powershell
py -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:REVERSE_API_SECRET = "your-local-demo-secret"
```

## Reverse the GET request step by step

1. Open DevTools and select **Network**. Submit the page's GET request and
   select the successful `secret-data` row.
2. Record the request URL, method, all request headers, status, and response.
   This GET has no request body or query string. At first, do not assume any
   header is unnecessary.
3. Use **Copy → Copy as cURL (cmd)** twice and compare the copies locally in
   VS Code. Keep the inputs and timestamp unchanged for this comparison.
   Headers such as `If-None-Match` may change independently of the signature.
4. Change only the timestamp, then send again. Observe whether the signature
   changes. Restore a current timestamp before making a successful request.
5. Change only the shared secret and send again; observe the server's error.
   Restore the correct local demo secret afterward.
6. Add a query such as `?probe=1` to the URL while keeping the old signature.
   Observe whether the server accepts the modified request.
7. Follow the request's **Initiator** tab and call stack. Open the frame for
   the page's script, set a breakpoint where the signature is assigned, and
   step into the function. Observe the signing input, algorithm, output bytes,
   and conversion to hexadecimal.
8. Use `check_signature.py` to see whether Python reproduces the signature
   from one captured successful GET. Enter the timestamp and signature from
   that same request when prompted.

Do not share copied cURL commands or screenshots containing cookies, secrets,
or signatures.

## Reproduce the requests with Python

With the server still running and the Python environment activated:

```powershell
python get_secret_data.py
python post_echo.py
```

The GET script signs a fresh timestamp. The POST script serializes the JSON
body compactly and signs the exact body string it sends.

## What the easy demo teaches

- A browser request includes more than the fields visible in a form.
- Only controlled comparisons can show which changes affect a signature.
- HMAC-SHA256 uses a secret and an exact signing string; the secret itself is
  not sent in the API request headers.
- Method, path, timestamp, and body must match the signing input.
- A signature is not encryption. This local browser demo exposes its inputs
  and client-side code to the person using it.

Use the API only on this local demo or on systems you are authorized to test.
