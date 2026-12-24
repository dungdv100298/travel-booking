#!/usr/bin/env python3
"""Lấy access token của tài khoản dev: ./devauth.py staff1

Chỉ dùng ở máy dev. Staff có TOTP; Keycloak chỉ nhận mỗi mã một lần nên khi mã vừa dùng rồi
script đợi mã kế tiếp (tối đa 30 giây).
"""
import base64
import hashlib
import hmac
import json
import os
import struct
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ISSUER = os.environ.get("KEYCLOAK_ISSUER", "http://localhost:8180/realms/travelbook")
PASSWORD = "Dev@12345"
TOTP_SECRET = "KRZGC5TFNRBG633LIRSXMVDPORYDAMBR"
STAFF = ("staff1", "support1", "admin1")


def totp(at=None):
    counter = int((at or time.time()) // 30)
    digest = hmac.new(base64.b32decode(TOTP_SECRET), struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = digest[-1] & 0xF
    return f"{(struct.unpack('>I', digest[offset:offset + 4])[0] & 0x7FFFFFFF) % 1_000_000:06d}"


def token(user):
    name = user.split("@")[0]
    form = {
        "grant_type": "password",
        "client_id": "travelbook-dev-cli",
        "username": f"{name}@travelbook.dev",
        "password": PASSWORD,
    }
    for attempt in range(2):
        if name in STAFF:
            form["totp"] = totp()
        request = urllib.request.Request(
            f"{ISSUER}/protocol/openid-connect/token", urllib.parse.urlencode(form).encode())
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                return json.load(response)["access_token"]
        except urllib.error.HTTPError as error:
            if name not in STAFF or attempt:
                raise SystemExit(f"Không lấy được token cho {name}: {error.read().decode()}")
            time.sleep(30 - time.time() % 30 + 0.5)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    print(token(sys.argv[1]))
