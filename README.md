# AccessTrade API Learning Lab

This repository records a learning exercise about HTTP, browser redirects,
cookies, and API authentication observed around AccessTrade.

## Client perspective: login is a black box

These notes describe only what a client can observe: outgoing requests,
incoming responses, status codes, headers, response content, and cookies the
browser stores or sends. They make no assumptions about how the server stores
sessions, validates credentials, or exchanges an authorization code internally.

## Important: learning notes only

AccessTrade already provides a public Publisher API. For real integrations,
use that documented API and its supported access key. The browser-login
observations in this repository are only a lab exercise; they are not an
implementation guide and should not be followed to automate or reproduce
AccessTrade's live login flow.

- [Publisher API authentication](https://developers.accesstrade.vn/api-publisher-vietnamese/authentication.md)
- [Publisher campaigns API](https://developers.accesstrade.vn/api-publisher-vietnamese/lay-danh-sach-campaigns.md)

The documented Publisher API uses:

```http
Authorization: Token <access_key>
```

Do not confuse that documented API credential with a browser session cookie or
the Bearer authorization header observed on a separate portal API host.

## Concepts observed

The redacted browser capture was useful for learning these general concepts:

- A page can start an OAuth authorization flow before the user enters credentials.
- `302` and `Location` show navigation between the app, identity provider, and
  callback; a `200` response alone does not prove authentication completed.
- Cookies may be set before login for pre-authentication flow state. Their
  presence does not mean the user is authenticated, and cookie scope determines
  which hosts receive them.
- Third-party analytics cookies are distinct from authentication state.
- Static assets such as JavaScript, CSS, images, and locale JSON are not
  necessarily business API endpoints.
- A portal API may use a bearer authorization header, while a separately
  documented public API can use a different credential scheme.
- A `401` response without authorization and a `200` response in an
  authenticated browser are useful observations, but do not reveal the
  server's internal session implementation.

## Client-side OAuth state verification notes

A follow-up DevTools debugging pass confirmed that the initial redirect to
`/oauth/authorize` is not solely a server-side 302 chain; in the observed
SPA build, client-side JavaScript constructs the authorization URL and
generates the `state` parameter locally.

- **Eliminating non-auth assets:** Static and auxiliary resources seen during
  inspection — such as `googletagmanager.com/gtm.js` and
  `pub2.accesstrade.vn/manifest.json` — do not generate OAuth state.
- **Locating the bundle:** Searching only `main.*.js` missed the literal
  redirect string. Enabling Event Listener Breakpoints for `beforeunload` on
  the portal side paused navigation and surfaced `n.sso_login` in the Call
  Stack inside the dynamic webpack chunk `35.daba14f83ae41dd3f587.js`
  (note that chunk filenames and hashes are build-specific and may disappear
  from DevTools Sources after navigating to another origin such as
  `id.accesstrade.vn/login`).
- **Inspecting `sso_login` and `randomStr`:** Inside `35.daba14f83ae41dd3f587.js`,
  `n.prototype.sso_login` assembles the `redirect_uri`
  (`/auth/login-sso?callback_url=...&lang=vi`) and assigns
  `window.location.href` with `client_id`, `scope=user_info`,
  `response_type=code`, `redirect_uri`, and `&state=` appended from
  `this.randomStr(64)`.
- **Randomness properties:** `n.prototype.randomStr(l)` builds a 64-character
  alphanumeric string (A-Z, a-z, 0-9) using `Math.random()` in the
  browser — with no server-issued nonce, cryptographic signature, or CSPRNG
  guarantee observed on the client.

## Observed request sequence

These are requests and responses observed by the client in DevTools. Before doing 
things below, remember to turn on 2 options keep log and disable cache, because 
this flow can refresh data. So, It will remove old requests, if you don't choose 
keep log. Query and payload values are intentionally omitted; analytics and 
static-resource requests may appear in a different order on another page load.

1. The browser sends `GET https://pub2.accesstrade.vn/`; the response is `200`
   and has no `Set-Cookie` header.
2. While the page loads, third-party responses set tracking cookies such as
   `test_cookie` on `doubleclick.net` and `fr` on `facebook.com`. These are not
   AccessTrade login cookies.
3. The page initiates `GET id.accesstrade.vn/oauth/authorize` with OAuth
   parameters. The response is `302` to `/login` and sets `SESSION`. This
   happens before credentials are entered. (this will send your credentials 
   via form object's funtion).
4. `GET id.accesstrade.vn/login` returns `200`; the request includes `SESSION`
   and the response sets `redirect_uri`.
5. A logo-resource request has a `Location` pointing to the logo image and
   also returns `Set-Cookie: redirect_uri`. This is a separate resource
   request, not evidence of login.
6. After the form is submitted, `POST id.accesstrade.vn/login` returns `302`
   to the identity-provider host and sets `SESSION`. This status alone does
   not prove authentication succeeded.
7. `GET` to the identity-provider root returns `302` to
   `pub2.accesstrade.vn/auth/login-sso`; the response sets
   `last_redirect_time`.
8. `GET /auth/login-sso` on `pub2` returns HTML `200` with no observed
   `Set-Cookie`. The request does not send the host-only cookie from
   `id.accesstrade.vn`.
9. Another `/oauth/authorize` request follows (this trigger because of 
   Angular file in `/auth/login-sso` response, this file is 
   `35.daba14f83ae41dd3f587.js`); its response is `302` back to the 
   `/auth/login-sso` callback with `code` and `state` parameters. These 
   state and code will be created in `35.daba14f83ae41dd3f587.js` file. 
   You have to use debugger and choose the function beforerunload (go 
   to Source tab in devtools > expand Event listener breakpoints group 
   in the right panel > expand Load group and choose beforerunload option).
10. The callback `GET /auth/login-sso` returns `200`; no `Set-Cookie` was
    observed in that response. This does not reveal how the backend processes
    or exchanges the authorization code.
11. After the portal loads, `GET pub2-api.accesstrade.vn/v1/publisher/core/info`
    returns JSON `200`, and the request has an `Authorization: Bearer ...`
    header. Opening the same endpoint directly in an incognito profile
    returns `401` with a missing access-type message.
12. `GET /assets/i18n/vi.json` returns JSON `200`; it is a locale resource,
    not evidence of an authentication API.
13. `POST /v1/product_link/` returns JSON `200`. This is a separate business
    request and should not be used as a login test because a POST can perform
    an action.

**What remains unknown:** how the server validates sessions internally, where
the portal obtains or stores the Bearer token, and how the backend processes
the authorization code. Do not infer these details from status codes, cookie
names, or redirects alone.

These notes intentionally omit all cookie values, bearer tokens, authorization
codes, OAuth state values, credentials, and personal response data. Never
commit or share those values. Treat any exposed session or bearer token as
compromised and revoke it.

## Scope

Use the official Publisher API for authorized work. Keep browser inspection
limited to learning protocol concepts, and do not replay captured cookies,
tokens, authorization codes, or private portal requests against the live
service. For hands-on request reproduction, use a local application or a
test environment you control.
