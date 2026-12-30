import os
from http.cookiejar import MozillaCookieJar
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import httpx
from dotenv import load_dotenv

load_dotenv()

AUTHORIZE_URL = "https://id.accesstrade.vn/oauth/authorize"
LOGIN_URL = "https://id.accesstrade.vn/login"
SSO_LOGIN_URL = "https://pub2-api.accesstrade.vn/user/sso_login"
CORE_INFO_URL = "https://pub2-api.accesstrade.vn/v1/publisher/core/info"


def exchange_sso_token(client: httpx.Client, code: str, callback_url: str = "https://pub2.accesstrade.vn/") -> str:
    resp = client.get(
        SSO_LOGIN_URL,
        params={
            "code": code,
            "callback_url": callback_url,
            "lang": "vi",
        },
    )
    resp.raise_for_status()
    payload = resp.json()
    if not payload.get("success"):
        raise RuntimeError(f"sso_login failed: {payload}")
    return payload["data"]["token"]


def fetch_core_info(client: httpx.Client, bearer_token: str) -> dict:
    resp = client.get(
        CORE_INFO_URL,
        headers={"authorization": f"Bearer {bearer_token}"},
    )
    resp.raise_for_status()
    return resp.json()


def main() -> None:
    cookie_path = Path(__file__).with_name("cookies.txt")
    cookies = MozillaCookieJar(str(cookie_path))

    username = os.getenv("USER_NAME")
    password = os.getenv("PASSWORD")
    if not username or not password:
        raise RuntimeError("Check your .env file, missing keywords")

    # Điền đúng bộ tham số OAuth từ lần bắt DevTools gần nhất (state phải khớp phiên authorize)
    authorize_params = {
        "client_id": "client_mp_portal",
        "scope": "user_info",
        "response_type": "code",
        "redirect_uri": "https://pub2.accesstrade.vn/auth/login-sso?callback_url=https%3A%2F%2Fpub2.accesstrade.vn%2F&lang=vi",
        "state": "<state_from_authorize>",
    }

    headers = {
        "user-agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36"
        ),
    }

    with httpx.Client(cookies=cookies, headers=headers, follow_redirects=False, timeout=30.0) as client:
        # 1. Khởi tạo OAuth -> 302 /login (nạp SESSION)
        auth_resp = client.get(AUTHORIZE_URL, params=authorize_params)
        login_page_url = httpx.URL(LOGIN_URL).join(auth_resp.headers["location"]) if "location" in auth_resp.headers else LOGIN_URL

        # 2. Mở /login (nạp redirect_uri cookie)
        client.get(login_page_url)

        # 3. Submit credentials
        post_resp = client.post(
            LOGIN_URL,
            data={"username": username, "password": password},
            headers={
                "content-type": "application/x-www-form-urlencoded",
                "origin": "https://id.accesstrade.vn",
                "referer": str(login_page_url),
            },
        )

        # 4. Đi theo chuỗi redirect sau login để bắt `code` ở callback `/auth/login-sso`
        next_url = post_resp.headers.get("location")
        auth_code = None
        for _ in range(10):
            if not next_url:
                break
            hop = client.get(next_url)
            parsed = urlparse(str(hop.url))
            qs = parse_qs(parsed.query)
            if "code" in qs:
                auth_code = qs["code"][0]
                break
            next_url = hop.headers.get("location")

        if not auth_code:
            raise RuntimeError("Không bắt được authorization code từ chuỗi redirect")

        # 5. Đổi code -> Bearer token
        bearer_token = exchange_sso_token(client, auth_code)

        # 6. Kiểm chứng bằng API read-only
        core_info = fetch_core_info(client, bearer_token)
        print("CORE INFO OK:", list(core_info.keys()) if isinstance(core_info, dict) else type(core_info))

    cookies.save(ignore_discard=True, ignore_expires=True)


if __name__ == "__main__":
    main()
