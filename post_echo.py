import hashlib
import json
import os
import time

import httpx
from dotenv import load_dotenv

BASE_URL = "http://localhost:8003"
PATH = "/api/session/echo-signed"
BODY = {
    "message": "Hello from Python",
    "count": 1,
}

load_dotenv()

REVERSE_API_SECRET = os.environ.get("REVERSE_API_SECRET")
if not REVERSE_API_SECRET:
    raise SystemExit("Set REVERSE_API_SECRET before running this script.")

body_string = json.dumps(BODY, separators=(",", ":"), ensure_ascii=False)

with httpx.Client(base_url=BASE_URL, timeout=10) as client:
    login = client.post(
        "/api/session/login",
        json={"secret": REVERSE_API_SECRET},
    )
    print("Login status:", login.status_code)
    login.raise_for_status()

    challenge_response = client.get("/api/session/challenge")
    print("Challenge status:", challenge_response.status_code)
    challenge_response.raise_for_status()

    nonce = challenge_response.json()["nonce"]
    timestamp = str(int(time.time() * 1000))
    message = "\n".join([nonce, "POST", PATH, timestamp, body_string])
    bogus = hashlib.sha256(message.encode("utf-8")).hexdigest()

    response = client.post(
        PATH,
        content=body_string.encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "X-Bogus": bogus,
            "X-Nonce": nonce,
            "X-Timestamp": timestamp,
        },
    )
    print("Echo status:", response.status_code)
    print("Echo response:", response.text)
    response.raise_for_status()
