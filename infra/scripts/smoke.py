#!/usr/bin/env python3
"""Kiểm tra luồng chính qua gateway bằng token thật. Cần chạy seed_dev.py trước.

Mỗi lần chạy tự chọn ngày ngẫu nhiên, và hủy các booking nó tạo ra.
"""
import concurrent.futures
import datetime
import json
import os
import random
import sys
import time
import urllib.error
import urllib.request
import uuid

import devauth

GATEWAY = os.environ.get("GATEWAY_URL", "http://localhost:8090")
failures = []


def call(method, path, token=None, body=None, key=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if key:
        headers["Idempotency-Key"] = key
    request = urllib.request.Request(
        GATEWAY + path, method=method, headers=headers, data=None if body is None else json.dumps(body).encode())
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        raw = error.read()
        return error.code, json.loads(raw) if raw else {}


def check(name, actual, expected):
    ok = actual == expected
    print(("ĐẠT  " if ok else "HỎNG ") + name + ("" if ok else f": nhận {actual!r}, cần {expected!r}"))
    if not ok:
        failures.append(name)


def outcome(result):
    """Rút gọn thành mã HTTP, kèm code khi là lỗi."""
    status, body = result
    return status if status < 400 else (status, body.get("code"))


def main():
    client1, client2 = devauth.token("client1"), devauth.token("client2")
    supplier1, supplier2 = devauth.token("supplier1"), devauth.token("supplier2")
    support = devauth.token("support1")

    homestay = call("GET", "/api/v1/properties/tay-ho-boutique-homestay")[1]
    attic = next(r for r in homestay["roomTypes"] if r["name"] == "Căn gác mái")
    today = datetime.date.today()
    start = today + datetime.timedelta(days=random.randint(40, 240))

    def day(offset):
        return (start + datetime.timedelta(days=offset)).isoformat()

    def booking(check_in, check_out, **changes):
        return {
            "roomTypeId": attic["id"], "checkIn": check_in, "checkOut": check_out, "rooms": 1, "adults": 2,
            "children": 0, "guest": {"fullName": "Khách Thử", "email": "khach@example.com", "phone": "0912 345 678"},
            **changes,
        }

    status, found = call("GET", "/api/v1/properties?city=ha-noi")
    check("tìm thành phố không dấu", (status, found["totalItems"]), (200, 2))
    check("property chưa duyệt không lộ ra", outcome(call("GET", "/api/v1/properties/phu-quoc-sunset-bungalow")),
          (404, "NOT_FOUND"))

    query = f"/api/v1/availability?propertyIds={homestay['id']}&checkIn={day(0)}&checkOut={day(3)}&adults=2"

    def attic_now():
        return next(r for r in call("GET", query)[1][0]["roomTypes"] if r["roomTypeId"] == attic["id"])

    before = attic_now()
    if not before["bookable"]:
        raise SystemExit("Ngày ngẫu nhiên đã có người đặt, hãy chạy lại")
    total = before["price"]["totalAmount"]

    check("đặt phòng khi chưa đăng nhập", outcome(call("POST", "/api/v1/bookings", None, booking(day(0), day(3)), "k" * 8)),
          (401, "UNAUTHENTICATED"))
    check("supplier không đặt phòng được", outcome(call("POST", "/api/v1/bookings", supplier1, booking(day(0), day(3)), "k" * 8)),
          (403, "FORBIDDEN"))
    check("giá đã đổi", outcome(call("POST", "/api/v1/bookings", client1,
          booking(day(0), day(3), expectedTotalAmount=total - 1), str(uuid.uuid4()))), (409, "PRICE_CHANGED"))

    key = str(uuid.uuid4())
    body = booking(day(0), day(3), expectedTotalAmount=total)
    status, created = call("POST", "/api/v1/bookings", client1, body, key)
    check("giữ chỗ", (status, created.get("status"), created.get("totalAmount")), (201, "PENDING", total))
    status, again = call("POST", "/api/v1/bookings", client1, body, key)
    check("gửi trùng Idempotency-Key", (status, again.get("id")), (200, created["id"]))
    check("cùng key khác nội dung", outcome(call("POST", "/api/v1/bookings", client1, booking(day(0), day(2)), key)),
          (422, "IDEMPOTENCY_KEY_REUSED"))
    check("phòng đang giữ không còn trống", attic_now()["reason"], "NOT_ENOUGH_ROOMS")
    check("giữ lại đúng phòng và ngày đang giữ", outcome(call("POST", "/api/v1/bookings", client1, body, str(uuid.uuid4()))),
          (409, "BOOKING_ALREADY_HELD"))
    check("khoảng ngày chồng nhau", outcome(call("POST", "/api/v1/bookings", client2,
          booking(day(2), day(4)), str(uuid.uuid4()))), (409, "ROOM_UNAVAILABLE"))
    check("booking của người khác", outcome(call("GET", f"/api/v1/bookings/{created['id']}", client2)),
          (404, "NOT_FOUND"))

    calendar = f"/api/v1/supplier/room-types/{attic['id']}/inventory"
    status, own = call("GET", f"{calendar}?from={day(0)}&to={day(0)}", supplier1)
    check("supplier thấy phòng đang giữ", (status, own["days"][0]["held"]), (200, 1))
    check("supplier khác không xem được lịch", outcome(call("GET", f"{calendar}?from={day(0)}&to={day(0)}", supplier2)),
          (404, "NOT_FOUND"))
    check("supplier khác không sửa được lịch", outcome(call("PUT", calendar, supplier2,
          {"from": day(0), "to": day(0), "price": 1000})), (404, "NOT_FOUND"))
    check("giảm số phòng dưới số đã giữ", outcome(call("PUT", calendar, supplier1,
          {"from": day(0), "to": day(0), "totalRooms": 0})), (409, "INVENTORY_BELOW_BOOKED"))
    check("supplier khác không xem được property", outcome(call("GET", f"/api/v1/supplier/properties/{homestay['id']}", supplier2)),
          (404, "NOT_FOUND"))
    check("staff không có quyền duyệt", outcome(call("GET", "/api/v1/admin/properties", support)), (403, "FORBIDDEN"))
    check("client không vào được admin", outcome(call("GET", "/api/v1/admin/properties", client1)), (403, "FORBIDDEN"))

    status, cancelled = call("POST", f"/api/v1/bookings/{created['id']}/cancel", client1, {"reason": "Thử hủy"})
    check("hủy booking", (status, cancelled.get("status")), (200, "CANCELLED"))
    check("hủy lần hai", outcome(call("POST", f"/api/v1/bookings/{created['id']}/cancel", client1, {"reason": "x"})),
          (409, "BOOKING_NOT_PENDING"))
    check("hủy xong phòng trống lại", attic_now()["bookable"], True)

    # 20 người cùng đặt phòng cuối cùng qua gateway; bản 100 luồng nằm trong integration test.
    with concurrent.futures.ThreadPoolExecutor(20) as pool:
        results = list(pool.map(lambda i: call("POST", "/api/v1/bookings", client1 if i % 2 else client2,
                                               booking(day(0), day(3)), str(uuid.uuid4())), range(20)))
    codes = sorted(str(outcome(r)) for r in results)
    check("20 người tranh phòng cuối", (codes.count("201"), codes.count("(409, 'ROOM_UNAVAILABLE')"),
                                    codes.count("(409, 'BOOKING_ALREADY_HELD')")), (1, 10, 9))
    for status, winner in results:
        if status == 201:
            for token in (client1, client2):
                call("POST", f"/api/v1/bookings/{winner['id']}/cancel", token, {"reason": "Dọn sau khi thử"})
    check("dọn xong phòng trống lại", attic_now()["bookable"], True)

    print(f"\n{'Có lỗi: ' + ', '.join(failures) if failures else 'Tất cả đều đạt'}")
    sys.exit(bool(failures))


if __name__ == "__main__":
    main()
