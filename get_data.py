import hashlib
import os
import time

import httpx


from dotenv import load_dotenv

load_dotenv()

REVERSE_API_SECRET = os.environ.get("REVERSE_API_SECRET")

with httpx.Client(timeout=10) as client:
    login = client.post(
        "http://localhost:8003/api/session/login",
        json={"secret": REVERSE_API_SECRET},
    )
    print("Login status:", login.status_code)
    login.raise_for_status()

    response = client.get(
        "http://localhost:8003/api/session/challenge",
    )
    print("Challenge status:", response.status_code)
    response.raise_for_status()

    data = response.json()
    nonce = data.get("nonce")
    timestamp = str(int(time.time() * 1000))
    message = [nonce, "GET", "/api/session/secret-data", timestamp, ""]
    message_str = "\n".join(message)
    data = message_str.encode("utf-8") if isinstance(message_str, str) else message_str
    bogus = hashlib.sha256(data).hexdigest()

    response = client.get(
        "http://localhost:8003/api/session/secret-data",
        headers={
            "X-Bogus": bogus,
            "X-Nonce": nonce,
            "X-Timestamp": timestamp,
        },
    )

    print("Secret data status:", response.status_code)
    print("Secret data response:", response.json())