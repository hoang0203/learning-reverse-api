import hashlib
import hmac
from getpass import getpass


secret = getpass("Shared secret: ")
timestamp = input("Timestamp from the successful request: ").strip()
expected_signature = input("X-Signature from that request: ").strip()

signing_string = f"GET\n/api/secret-data\n{timestamp}\n"

actual_signature = hmac.new(
    secret.encode("utf-8"),
    signing_string.encode("utf-8"),
    hashlib.sha256,
).hexdigest()

print("Python recreated the signature:", hmac.compare_digest(
    actual_signature,
    expected_signature,
))
