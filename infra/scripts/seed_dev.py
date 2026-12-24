#!/usr/bin/env python3
"""Tạo dữ liệu mẫu cho dev bằng cách gọi API thật qua gateway, giống supplier và staff thao tác.

Chạy lại được nhiều lần: property đã có (theo tên) thì bỏ qua.
"""
import datetime
import json
import os
import time
import urllib.error
import urllib.request

import devauth

GATEWAY = os.environ.get("GATEWAY_URL", "http://localhost:8090")
DAYS_OPEN = 270


def call(token, method, path, body=None):
    request = urllib.request.Request(
        GATEWAY + path,
        method=method,
        data=None if body is None else json.dumps(body).encode(),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        error.add_note(f"{method} {path}: {error.read().decode()}")
        raise


def images(seed, captions):
    return [
        {"url": f"https://picsum.photos/seed/{seed}-{i}/1200/800", "caption": caption}
        for i, caption in enumerate(captions, 1)
    ]


GALLERY = ["Mặt tiền", "Sảnh chính", "Phòng ngủ", "Khu vực chung", "Phòng tắm", "Khung cảnh xung quanh"]


def prop(seed, name, kind, stars, short, description, address, location, amenities, rooms, **extra):
    street, ward, district, city = address
    return {
        "input": {
            "name": name,
            "type": kind,
            "starRating": stars,
            "shortDescription": short,
            "description": description,
            "address": {"street": street, "ward": ward, "district": district, "city": city},
            "latitude": location[0],
            "longitude": location[1],
            "images": images(seed, GALLERY),
            "amenities": amenities,
            "customAmenities": extra.get("custom", []),
            "checkInTime": "14:00",
            "checkOutTime": "12:00",
            "cancellationPolicy": extra.get("policy", "FLEXIBLE"),
            "confirmationMode": extra.get("confirm", "INSTANT"),
            "houseRules": extra.get("rules", ["Không hút thuốc trong phòng", "Không mang thú cưng"]),
        },
        "rooms": [
            {
                "name": r[0], "bedType": r[1], "areaSqm": r[2], "maxAdults": r[3], "maxChildren": r[4],
                "totalRooms": r[5], "basePrice": r[6], "amenities": r[7],
                "description": f"{r[0]} rộng {r[2]}m², {r[1]}, phù hợp cho {r[3]} người lớn.",
                "images": images(f"{seed}-room{i}", ["Phòng ngủ", "Phòng tắm"]),
            }
            for i, r in enumerate(rooms, 1)
        ],
        "status": extra.get("status", "APPROVED"),
    }


SUPPLIERS = {
    "supplier1": [
        prop("grand-hanoi", "The Grand Hà Nội", "HOTEL", 5,
             "Khách sạn 5 sao boutique với tầm nhìn ra hồ Hoàn Kiếm, trung tâm phố cổ",
             "The Grand Hà Nội nằm giữa phố cổ, cách hồ Hoàn Kiếm vài phút đi bộ. Khách sạn có hồ bơi trên sân "
             "thượng, spa và nhà hàng phục vụ món Việt.\n\nTừ khách sạn, bạn dễ dàng đi bộ tới Nhà thờ Lớn, chợ "
             "Đồng Xuân và Nhà hát Múa rối Thăng Long.",
             ("36 Hàng Mã", "Hàng Mã", "Hoàn Kiếm", "Hà Nội"), (21.0365, 105.8482),
             ["WIFI", "POOL", "BREAKFAST", "PARKING", "SPA", "GYM", "RESTAURANT", "ELEVATOR", "RECEPTION_24H"],
             [("Deluxe Room", "1 giường King", 25, 2, 1, 8, 850000, ["AIR_CONDITIONING", "TV", "CITY_VIEW"]),
              ("Suite Premier", "1 giường King và sofa", 45, 2, 2, 3, 1500000,
               ["AIR_CONDITIONING", "TV", "JACUZZI", "MINIBAR", "BALCONY"])],
             custom=["Trà chiều miễn phí"]),
        prop("tay-ho", "Tây Hồ Boutique Homestay", "HOMESTAY", None,
             "Homestay yên tĩnh ven hồ Tây, có bếp chung và sân vườn",
             "Căn nhà ba tầng ven hồ Tây được cải tạo thành homestay với năm phòng riêng. Khách dùng chung bếp, sân "
             "vườn và xe đạp để dạo quanh hồ. Chủ nhà sống ngay tầng trệt và sẵn lòng gợi ý quán ăn địa phương.",
             ("12 ngõ 52 Tô Ngọc Vân", "Quảng An", "Tây Hồ", "Hà Nội"), (21.0686, 105.8232),
             ["WIFI", "KITCHEN", "LAUNDRY", "PET_FRIENDLY"],
             [("Phòng đôi nhìn vườn", "1 giường đôi", 18, 2, 0, 4, 450000, ["AIR_CONDITIONING"]),
              ("Căn gác mái", "1 giường đôi", 22, 2, 1, 1, 520000, ["AIR_CONDITIONING", "BALCONY"])],
             policy="MODERATE", rules=["Giữ yên tĩnh sau 22:00", "Không hút thuốc trong nhà"]),
        prop("sapa", "Mây Sa Pa Lodge", "RESORT", 4,
             "Nghỉ dưỡng trên sườn đồi, nhìn ra thung lũng Mường Hoa",
             "Mây Sa Pa Lodge gồm các căn bungalow bằng gỗ và đá trên sườn đồi Lao Chải. Mỗi căn có lò sưởi và ban "
             "công nhìn ra ruộng bậc thang. Nhà hàng dùng rau và thịt mua từ bản làng gần đó.",
             ("Bản Lao Chải", "Lao Chải", "Sa Pa", "Lào Cai"), (22.3056, 103.8897),
             ["WIFI", "BREAKFAST", "RESTAURANT", "PARKING", "FAMILY_ROOM"],
             [("Bungalow thung lũng", "1 giường King", 32, 2, 1, 6, 1200000, ["BALCONY", "BATHTUB"]),
              ("Bungalow gia đình", "2 giường đôi", 48, 4, 2, 2, 1950000, ["BALCONY", "BATHTUB"])],
             policy="STRICT"),
        prop("dalat-draft", "Nhà Gỗ Đồi Thông Đà Lạt", "VILLA", None,
             "Biệt thự gỗ giữa đồi thông, đang hoàn thiện thông tin",
             "Bản nháp, sẽ bổ sung mô tả.",
             ("Đường Khe Sanh", "Phường 10", "Đà Lạt", "Lâm Đồng"), (11.9284, 108.4583),
             ["WIFI", "KITCHEN"], [], status="DRAFT"),
    ],
    "supplier2": [
        prop("da-nang", "Sea View Resort Đà Nẵng", "RESORT", 5,
             "Resort sát biển Mỹ Khê với hồ bơi vô cực và bãi biển riêng",
             "Sea View Resort nằm ngay bãi biển Mỹ Khê, có hồ bơi vô cực, khu vui chơi trẻ em và ba nhà hàng. Từ "
             "resort tới cầu Rồng khoảng mười phút đi xe, tới phố cổ Hội An khoảng ba mươi phút.",
             ("99 Võ Nguyên Giáp", "Mỹ An", "Ngũ Hành Sơn", "Đà Nẵng"), (16.0471, 108.2497),
             ["WIFI", "POOL", "BEACH_ACCESS", "BREAKFAST", "SPA", "GYM", "BAR", "AIRPORT_SHUTTLE", "FAMILY_ROOM"],
             [("Ocean Deluxe", "1 giường King", 35, 2, 1, 10, 1800000, ["SEA_VIEW", "BALCONY", "TV"]),
              ("Ocean Suite", "1 giường King và sofa", 60, 3, 2, 4, 3200000, ["SEA_VIEW", "BATHTUB", "MINIBAR"])],
             confirm="MANUAL"),
        prop("hoi-an", "Hội An Riverside Villa", "VILLA", 4,
             "Villa bên sông Thu Bồn, đi bộ tới phố cổ, có hồ bơi riêng",
             "Villa ba phòng ngủ bên sông Thu Bồn, cách chùa Cầu mười phút đi bộ. Khách thuê trọn căn, dùng riêng hồ "
             "bơi và bếp. Quản gia có mặt vào ban ngày để hỗ trợ đặt xe, đặt tour và chuẩn bị bữa sáng.",
             ("18 Nguyễn Du", "Minh An", "Hội An", "Quảng Nam"), (15.8765, 108.3238),
             ["WIFI", "POOL", "KITCHEN", "PARKING", "BREAKFAST"],
             [("Trọn villa 3 phòng ngủ", "3 giường King", 180, 6, 3, 1, 4500000, ["AIR_CONDITIONING", "BATHTUB"])],
             policy="NON_REFUNDABLE"),
        prop("sai-gon", "Căn hộ Bến Thành Central", "APARTMENT", 3,
             "Căn hộ dịch vụ gần chợ Bến Thành, có bếp và máy giặt",
             "Căn hộ dịch vụ ngay trung tâm quận 1, cách chợ Bến Thành năm phút đi bộ. Mỗi căn có bếp đầy đủ dụng cụ, "
             "máy giặt và bàn làm việc, phù hợp cho cả chuyến công tác dài ngày.",
             ("45 Lê Thánh Tôn", "Bến Thành", "Quận 1", "Thành phố Hồ Chí Minh"), (10.7745, 106.6990),
             ["WIFI", "KITCHEN", "LAUNDRY", "ELEVATOR", "GYM"],
             [("Studio", "1 giường đôi", 30, 2, 1, 12, 780000, ["AIR_CONDITIONING", "TV", "CITY_VIEW"]),
              ("Căn hộ 2 phòng ngủ", "1 giường King, 2 giường đơn", 65, 4, 2, 5, 1450000,
               ["AIR_CONDITIONING", "TV", "BALCONY"])],
             policy="MODERATE"),
        prop("phu-quoc", "Phú Quốc Sunset Bungalow", "RESORT", 4,
             "Bungalow hướng hoàng hôn bên bãi Trường, đang chờ duyệt",
             "Hai mươi căn bungalow mái lá nằm dọc bãi Trường, mỗi căn có hiên riêng nhìn ra biển. Resort có dịch vụ "
             "lặn ngắm san hô, thuê thuyền kayak và đưa đón miễn phí từ sân bay Phú Quốc.",
             ("Đường Trần Hưng Đạo", "Dương Tơ", "Phú Quốc", "Kiên Giang"), (10.1789, 103.9676),
             ["WIFI", "POOL", "BEACH_ACCESS", "BAR", "AIRPORT_SHUTTLE"],
             [("Bungalow hướng biển", "1 giường King", 38, 2, 1, 20, 2100000, ["SEA_VIEW", "BALCONY"])],
             status="PENDING_REVIEW"),
    ],
}


def open_calendar(token, room):
    """Mở bán 9 tháng; đêm thứ Sáu và thứ Bảy đắt hơn 20%."""
    today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=7)).date()
    path = f"/api/v1/supplier/room-types/{room['id']}/inventory"
    period = {"from": today.isoformat(), "to": (today + datetime.timedelta(days=DAYS_OPEN)).isoformat()}
    for attempt in range(30):
        try:
            call(token, "PUT", path, {**period, "price": room["basePrice"], "totalRooms": room["totalRooms"]})
            break
        except urllib.error.HTTPError as error:
            # Loại phòng mới sang booking-service qua Kafka nên có thể chậm một chút.
            if error.code != 404 or attempt == 29:
                raise
            time.sleep(1)
    weekend = room["basePrice"] * 12 // 10
    call(token, "PUT", path, {**period, "daysOfWeek": ["FRIDAY", "SATURDAY"], "price": weekend})


def main():
    staff = None
    for supplier, properties in SUPPLIERS.items():
        token = devauth.token(supplier)
        existing = {p["name"] for p in call(token, "GET", "/api/v1/supplier/properties?limit=100")["items"]}
        for item in properties:
            name = item["input"]["name"]
            if name in existing:
                print(f"Đã có: {name}")
                continue
            created = call(token, "POST", "/api/v1/supplier/properties", item["input"])
            path = f"/api/v1/supplier/properties/{created['id']}"
            for room in item["rooms"]:
                open_calendar(token, call(token, "POST", f"{path}/room-types", room))
            if item["status"] != "DRAFT":
                submitted = call(token, "POST", f"{path}/submit")
                if item["status"] == "APPROVED":
                    staff = staff or devauth.token("staff1")
                    call(staff, "POST", f"/api/v1/admin/properties/{created['id']}/approve",
                         {"version": submitted["version"]})
            print(f"Đã tạo: {name} ({item['status']})")


if __name__ == "__main__":
    main()
