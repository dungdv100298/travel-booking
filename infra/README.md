# Chạy Travel Booking bằng Docker

Cần Docker Desktop được cấp ít nhất 6 GB RAM. Không cần file `.env`; muốn đổi mật khẩu dev thì sao chép `.env.example` thành `.env`.

## Toàn bộ hệ thống

```bash
cd infra
COMPOSE_PARALLEL_LIMIT=2 docker compose --profile app build   # lần đầu, và khi code đổi
docker compose --profile app up -d
docker compose --profile app ps
```

Bỏ qua lệnh `build` thì `up` tự build image còn thiếu, nhưng tốn CPU hơn vì build cùng lúc.

Mở http://localhost:3100. Tài khoản dev ở [backend/README.md](../backend/README.md#tài-khoản-dev). Container `seed` tạo dữ liệu mẫu rồi tự dừng; trạng thái `Exited (0)` là đúng.

Kiểm tra luồng chính bằng token thật: `./scripts/smoke.py` (cần Python 3).

## Chỉ hạ tầng

Dùng khi chạy service trên máy để debug:

```bash
docker compose up -d --wait
```

Rồi chạy service theo [backend/README.md](../backend/README.md). Dừng phần ứng dụng trong Docker trước, vì hai cách dùng chung cổng:

```bash
docker compose --profile app stop frontend api-gateway user-service catalog-service booking-service payment-service search-service notification-service
```

## Cổng trên máy

Mọi cổng chỉ mở ở `127.0.0.1`.

| Thành phần | Cổng |
| --- | --- |
| Frontend | 3100 |
| API Gateway | 8090 |
| Các service | 8101–8106 |
| Keycloak | 8180, trang quản trị `admin` / `admin-dev` |
| PostgreSQL | 5433 |
| Redis cache, Redis session | 6380, 6381 |
| Kafka | 9094 |

## Dừng và xóa dữ liệu

```bash
docker compose --profile app down      # dừng, giữ dữ liệu
docker compose --profile app down -v   # xóa cả database, phiên đăng nhập và Kafka
```

Keycloak chỉ đọc `keycloak/travelbook-realm.json` khi database còn trống. Sửa file này thì phải `down -v` rồi chạy lại, hoặc sửa trong trang quản trị.

## Vì sao cấu hình như vậy

- **Token dùng được ở cả hai chế độ:** `KC_HOSTNAME` cố định `iss` là `http://localhost:8180/realms/travelbook`. Container lấy khóa công khai qua `http://keycloak:8080` bằng biến `KEYCLOAK_JWKS_URI`.
- **Kafka có hai listener:** container dùng `kafka:9092`, máy dev dùng `localhost:9094`.
- **Container `frontend` có IP cố định** 172.30.90.10, vì gateway chỉ tin header `X-Forwarded-For` từ địa chỉ này. Các container khác nhận IP từ 172.30.90.128 (`ip_range`) để không chiếm mất nó. Nếu dải `172.30.90.0/24` trùng với mạng khác trên máy thì đổi mọi chỗ có `172.30.90` trong `compose.yaml`.

## Bộ nhớ

Đo bằng `docker stats` ngay sau khi chạy luồng chính. Tổng thực dùng khoảng 2,5 GB, tổng giới hạn khoảng 5,6 GB.

| Container | Thực dùng | Giới hạn |
| --- | --- | --- |
| keycloak | 564 MB | 1 GB |
| kafka | 348 MB | 768 MB |
| catalog-service | 329 MB | 512 MB |
| booking-service | 235 MB | 384 MB |
| api-gateway | 221 MB | 384 MB |
| user, payment, search, notification | 156–173 MB mỗi cái | 384 MB mỗi cái |
| postgres | 124 MB | 512 MB |
| frontend | 64 MB | 384 MB |
| redis-cache, redis-session | 12 MB mỗi cái | 128 MB mỗi cái |

Heap của mỗi service Java tối đa bằng 50% giới hạn (`MaxRAMPercentage` trong `backend/Dockerfile`).
