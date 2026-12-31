# Reverse API Learning Lab

A hands-on, local learning project for understanding how browser applications
communicate with APIs and how to reproduce authorized requests in Python. Start
with ordinary HTTP inspection, then move on to HMAC signatures, session
cookies, one-time challenges, and request-body signing.

> **Use this project only against this local demo or systems you own or are
> explicitly authorized to test.** The signing and browser checks in this
> project are educational examples, not production security controls.

> At each stage below, you can have an AI assistant read through this
> repository's code and walk you through the relevant files step by step, so
> you understand the underlying mechanics more deeply rather than just
> copy-pasting commands.

## Learning paths

| Branch | Focus |
| --- | --- |
| `easy-level` | Inspect GET and POST requests, understand HMAC-SHA256, and recreate signed requests. |
| `hard-level` | Follow a login/session-cookie flow, obtain a one-time nonce, and sign GET and POST requests with a demo `X-Bogus` value. |
| `practice-accesstrade` | Inspect the Login flow, and try to reverse it. |

The `main` branch contains this guide. Switch to a learning branch to get its
server, browser UI, and client scripts.

## Prerequisites (based on each branch)

- Git
- Node.js 18 or newer
- Python 3.10 or newer
- A browser with DevTools (Chrome or Firefox recommended)

## Get the project

```powershell
git clone https://github.com/hoang0203/learning-reverse-api.git
cd learning-reverse-api
git switch easy-level
```

Use the `hard-level` branch instead when you are ready for the session-cookie
exercise.
Use the `practice-accesstrade` branch if you want to jump in a real challenge.

## Start the easy-level demo

In PowerShell, open a terminal in the project directory and set a local
practice secret. Keep this terminal open while the server is running:

```powershell
$env:REVERSE_API_SECRET = "local-learning-secret"
npm install
npm start
```

The server listens at [http://localhost:8003](http://localhost:8003).

In a second PowerShell terminal, create a Python environment, install the
client dependency, and set the same practice secret:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:REVERSE_API_SECRET = "local-learning-secret"
```

The easy-level server and Python clients read the secret from the environment.
Do not put a real credential in source code or commit it to Git.

> Before moving on, ask an AI assistant to read `server.js` and the client
> scripts in this branch and explain, file by file, how the secret flows from
> the environment variable into the signing logic.

## Level 1: Observe the HTTP request

Open the demo page at [http://localhost:8003](http://localhost:8003), then use
DevTools:

1. Select the **Network** panel and perform an action in the page that sends an
   API request.
2. Record the request method, URL and path, query parameters, request headers,
   body, status code, and response. Do not assume a header is unnecessary
   until you have tested it.
3. Send the same action twice and compare the requests. Identify values that
   stay constant and values that change.
4. Change one input at a time and observe its effect on the request and
   response.
5. Use **Initiator** to locate the code that sent the request. In **Sources**,
   set a breakpoint and step through the client logic.

`Copy as fetch` is useful for reproducing a browser request, but it may not
show cookies as an explicit header. The browser manages cookies separately;
check the request in Network if you need to verify whether a cookie was sent.

> If any observation here is unclear, have an AI assistant walk through the
> corresponding frontend code in this repo with you step by step, rather than
> guessing from the Network tab alone.

## Level 2: Recreate an HMAC request

The easy-level branch protects these endpoints with HMAC-SHA256:

- `GET /api/secret-data`
- `POST /api/echo-signed`

Follow the client code and compare the signing input with the request. For this
demo, the signature depends on the shared secret and a canonical string
containing the method, path, timestamp, and body. The exact path and body
serialization matter.

Try the Python clients on `easy-level`:

```powershell
python check_signature.py
python get_secret_data.py
python post_echo.py
```

For the POST exercise, inspect how changing the JSON body changes the signing
input. The body sent to the server must represent the same data that was used
to calculate the signature.

> This is a good point to have an AI assistant read `check_signature.py`
> alongside the server's verification middleware and explain, step by step,
> why a one-character change in the body invalidates the signature.

## Level 3: Explore sessions and one-time challenges

Switch to the hard-level branch:

```powershell
git switch hard-level
```

This branch's Node server loads `REVERSE_API_SECRET` from a project-root
`.env` file using `dotenv`. Create that file with a local-only value:

```text
REVERSE_API_SECRET=local-learning-secret
```

The hard-level `.gitignore` excludes `.env`; keep the real value out of Git.
Install dependencies and run the server:

```powershell
npm install
npm start
```

For Python, create and activate an environment if you have not already, then
install this branch's dependencies:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

The hard-level Python clients load the same `.env` file. The browser UI and
server demonstrate this sequence:

1. The browser submits the shared secret to `POST /api/session/login`.
2. On success, the server creates a session and sends an `HttpOnly` cookie.
   The browser stores and sends it automatically for same-origin requests.
3. `GET /api/session/challenge` returns a random nonce and its expiry.
4. The client signs a request using the nonce, method, exact path, timestamp,
   and compact JSON body.
5. The server verifies the session, timestamp, one-time nonce, and request
   hash before returning data.

Use DevTools **Network** to inspect the login, challenge, and signed API
requests. Compare the response body from the challenge with the values used
when constructing the next request.

> Ask an AI assistant to read the session, challenge, and signing code in
> this branch together and explain, step by step, how the pieces (cookie,
> nonce, timestamp, body hash) combine to authorize a single request.

## Level 4: Real case with Accesstrade
Switch to the hard-level branch:

```powershell
git switch practice-accesstrade
```

let AI read this repos and guide you every steps


### Reproduce the hard-level requests in Python

These clients log in and make requests using a shared `httpx.Client`, which
keeps the session cookie between calls:

```powershell
python post_login.py
python get_data.py
python post_echo.py
```

`get_data.py` signs `GET /api/session/secret-data`. `post_echo.py` signs a
sample JSON body and sends it to `POST /api/session/echo-signed`; the endpoint
returns the parsed body so you can compare what you sent with what the server
received.

Each challenge nonce is short-lived and can be used once. Fetch a fresh
challenge for every attempt, including after a failed signature check.

## Troubleshooting

- **Login returns 401:** Check that the secret submitted to the server matches
  `REVERSE_API_SECRET`.
- **Challenge returns 401:** The request needs the session cookie issued by a
  successful login. In Python, use the same `httpx.Client` for login and the
  challenge request.
- **Signed request returns 401:** Fetch a new challenge, then check the exact
  method, path, timestamp units, nonce, and body serialization. A different
  path or body produces a different hash.
- **The browser request works but a standalone Python request does not:** A
  separate request does not automatically share the browser's cookie. Log in
  and call the API with one persistent client session.
- **The hard-level page returns 403 in Edge:** This is a demo browser check.
  The project asks you to use another browser; the check is not a security
  boundary.

> If you get stuck on any of these, have an AI assistant read the relevant
> server route and your failing request side by side and explain, step by
> step, where they diverge.

## Important limitations

- The hard-level `X-Bogus` value is a custom SHA-256 demo hash. It is not
  encryption, it is not keyed authentication, and it is not a third-party
  provider's algorithm.
- The Edge check relies on browser request metadata that can be spoofed.
- The shared secret is visible in the browser's login request during this
  local exercise. Do not reuse a real credential.
- This project is intentionally simplified for learning. Do not use it as a
  template for production authentication or security decisions.