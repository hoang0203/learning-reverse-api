# Reverse API Learning Demo

A local learning project for exploring a session-cookie flow and recreating
signed requests with Python.

## Requirements

- Node.js 18 or newer
- Python 3.10 or newer

## Configure the local demo secret

The server loads `REVERSE_API_SECRET` from a project-root `.env` file using
`dotenv`, or from the process environment. Create `.env` with a local practice
value; `.gitignore` keeps this file out of Git:

```powershell
REVERSE_API_SECRET=your-local-demo-secret
```

Install the Node dependencies and start the server:

```powershell
npm install
npm start
```

The server listens on http://localhost:8003. Keep this terminal open.

In another terminal, create a Python virtual environment and install the
client dependencies:

```powershell
py -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

The Python clients load the same `.env` file. For scripts that do not load
`.env`, set `$env:REVERSE_API_SECRET` in that terminal.

## Session cookie and X-Bogus demo

The browser UI demonstrates this flow:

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

### Explore a signed POST with Python

Use the browser's UI and DevTools **Network** to inspect a successful
`POST /api/session/echo-signed` request:

1. Note the request method, exact path, JSON body, and the `X-Nonce`,
   `X-Timestamp`, and `X-Bogus` headers. The browser obtains a fresh challenge
   before sending the POST.
2. Follow the request in `public/app.js` and observe that the signing message
   joins the nonce, method, exact path, timestamp, and compact JSON body with
   newline characters.
3. Open the **Sources** panel, find `public/app.js`, and click the line number
   next to the signing function to set a breakpoint. Trigger the POST from the
   page UI; execution will pause right there, with the current scope's
   variables visible in the **Scope** pane on the right.
4. With execution paused, use these DevTools stepping controls to move through
   the code one piece at a time:

   | Key | Action | What it does here |
   | --- | --- | --- |
   | `F8` | Resume script execution | Runs the code until the next breakpoint (or to completion if none). Use it once you've seen enough at the current pause point. |
   | `F10` | Step over next function call | Executes the current line and moves to the next one *without* diving into any function it calls. Good for skipping past helper code you already understand (e.g. `JSON.stringify`). |
   | `F11` | Step into next function call | Executes the current line and, if it calls a function, follows execution *inside* that function. Use this on the line that actually computes the SHA-256 hash, so you can watch the nonce, method, path, timestamp, and body get concatenated. |
   | `Shift+F11` | Step out of current function | Finishes running the rest of the current function and pauses right after it returns to the caller. Use it once you've seen what you need inside a function and want to pop back up a level. |

   A practical path through the signing code: `F10` over setup lines until you
   reach the call that builds the signing string, `F11` into it to watch the
   newline-joined string get assembled, then `Shift+F11` to return to the
   caller once you've inspected it, and `F8` to let the request actually go
   out.
5. Run `python post_echo.py`. It logs in, keeps the session cookie in one
   `httpx.Client`, obtains a fresh nonce, signs a sample JSON body, and sends
   that same body to the echo endpoint.
6. Confirm the response is HTTP 200 and that `youSent` matches the sample body.
   Change the `BODY` value in `post_echo.py` and compare the request and echoed
   response.

The challenge nonce is short-lived and one-time-use. The script fetches a new
one for each run; do not reuse a nonce after a failed signature check.

## Python dependencies

Python clients use `httpx` and `python-dotenv`; install them with
`pip install -r requirements.txt`. Hashing and HMAC use Python's standard
library modules.
