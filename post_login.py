import json
import os

import httpx


from dotenv import load_dotenv

load_dotenv()

REVERSE_API_SECRET = os.environ.get("REVERSE_API_SECRET")
if not REVERSE_API_SECRET:
    raise SystemExit("Set REVERSE_API_SECRET before running this script.")

url = "http://localhost:8003/api/session/login"
payload = {"secret": f"{REVERSE_API_SECRET}"}

body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)

response = httpx.post(
    url,
    content=body.encode("utf-8"),
    headers={
        "content-type": "application/json",
    },
    timeout=10,
)

print("HTTP status:", response.status_code)
print("Response:", response.text)
