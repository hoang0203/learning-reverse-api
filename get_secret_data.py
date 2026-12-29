import hashlib
import hmac
import os
import time

import httpx


API_KEY_ID = "demo-key-123"
SECRET = os.environ.get("REVERSE_API_SECRET")
if not SECRET:
    raise SystemExit("Set REVERSE_API_SECRET before running this script.")

url = "http://localhost:8003/api/secret-data"
timestamp = str(int(time.time() * 1000))
signing_string = f"GET\n/api/secret-data\n{timestamp}\n"

signature = hmac.new(
    SECRET.encode("utf-8"),
    signing_string.encode("utf-8"),
    hashlib.sha256,
).hexdigest()

response = httpx.get(
    url,
    headers={
        "X-Api-Key-Id": API_KEY_ID,
        "X-Timestamp": timestamp,
        "X-Signature": signature,
    },
    timeout=10,
)

print("HTTP status:", response.status_code)
print("Response:", response.text)
