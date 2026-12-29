import hashlib
import hmac
import json
import os
import time

import httpx


API_KEY_ID = "demo-key-123"
SECRET = os.environ.get("REVERSE_API_SECRET")
if not SECRET:
    raise SystemExit("Set REVERSE_API_SECRET before running this script.")

path = "/api/echo-signed"
url = f"http://localhost:8003{path}"
payload = {"hello": "world", "n": 7}

body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
timestamp = str(int(time.time() * 1000))
signing_string = f"POST\n{path}\n{timestamp}\n{body}"

signature = hmac.new(
    SECRET.encode("utf-8"),
    signing_string.encode("utf-8"),
    hashlib.sha256,
).hexdigest()

response = httpx.post(
    url,
    content=body.encode("utf-8"),
    headers={
        "Content-Type": "application/json",
        "X-Api-Key-Id": API_KEY_ID,
        "X-Timestamp": timestamp,
        "X-Signature": signature,
    },
    timeout=10,
)

print("HTTP status:", response.status_code)
print("Response:", response.text)
