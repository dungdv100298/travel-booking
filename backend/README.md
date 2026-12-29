# Backend Travel Booking

Bảy ứng dụng Spring Boot 4.2 trên Java 25, nối với nhau bằng REST và Kafka. Kiến trúc: [docs/tech-stack.md](../docs/tech-stack.md). API: [docs/contracts](../docs/contracts).

## Chạy trên máy

Cần Docker và JDK 25 (`sdk env install` đọc phiên bản trong `.sdkmanrc`; JDK mặc định của máy không đổi).

```bash
docker compose -f ../infra/compose.yaml up -d --wait   # hạ tầng
./dev.sh build && ./dev.sh start                       # 7 service, log ở .run/
../infra/scripts/seed_dev.py                           # dữ liệu mẫu, chạy lại được
../infra/scripts/smoke.py                              # kiểm tra luồng chính qua gateway
./dev.sh stop
```

Muốn chạy tất cả bằng Docker thì xem [infra/README.md](../infra/README.md). Hai cách dùng chung cổng nên chỉ chạy một.

| Ứng dụng | Cổng | Trạng thái |
| --- | --- | --- |
| api-gateway | 8090 | Kiểm tra JWT, vai trò theo đường dẫn, giới hạn tần suất |
| user-service | 8101 | Khung |
| catalog-service | 8102 | Property, loại phòng, duyệt listing |
| booking-service | 8103 | Tồn phòng, lịch giá, giữ chỗ, hủy, hết hạn, saga thanh toán |
| payment-service | 8104 | Thu tiền và hoàn tiền qua cổng giả lập; chưa nối cổng thật |
| search-service | 8105 | Khung |
| notification-service | 8106 | Khung |

"Khung" nghĩa là chạy được, có health và database riêng (trừ search), chưa có nghiệp vụ.

## Swagger

Mở http://localhost:8090/swagger-ui.html, chọn service ở góc trên bên phải. Để gọi thử API cần đăng nhập, lấy token bằng `../infra/scripts/devauth.py client1` rồi dán vào nút Authorize.

Tài liệu sinh từ controller và chỉ có ở profile `dev`. Đặc tả đầy đủ, gồm ví dụ và mã lỗi, vẫn là [docs/contracts](../docs/contracts). Service mới có API thì thêm route `<tên>-docs` và một dòng `springdoc.swagger-ui.urls` trong `application.yml` của gateway.

## Thanh toán ở dev

Bấm "Thanh toán" ở trang checkout sẽ mở cổng giả lập tại http://localhost:8104/simulator, có nút trả thành công, bị từ chối, báo trễ 20 giây, báo hai lần và bỏ dở. Cổng này chỉ bật ở profile `dev`, không thu tiền thật. Thiết kế và phần chưa làm: [docs/payment-flow.md](../docs/payment-flow.md).

Thêm cổng thật: viết một bean `PaymentGateway` trong package `gateway`; phần ghi nhận tiền, chống trùng và hoàn tiền dùng lại.

## Tài khoản dev

Mật khẩu chung: `Dev@12345`. Đăng nhập bằng email `<tên>@travelbook.dev`.

| Tên | Vai trò |
| --- | --- |
| `client1`, `client2` | Khách hàng |
| `supplier1`, `supplier2` | Nhà cung cấp, mỗi người có property riêng |
| `staff1` | Supplier Manager, duyệt được listing |
| `support1` | Customer Support, không duyệt được listing |
| `admin1` | Admin |

Ba tài khoản staff bắt buộc TOTP như production. Thêm secret `KRZGC5TFNRBG633LIRSXMVDPORYDAMBR` vào ứng dụng xác thực. Lấy token không cần trình duyệt: `../infra/scripts/devauth.py staff1`.

## Test

```bash
./mvnw verify                      # mọi module, cần Docker cho Testcontainers
./mvnw -pl booking-service -am test
```

Test tranh chấp phòng nằm ở `BookingConcurrencyTest`: 100 luồng đặt phòng cuối, khoảng ngày chồng nhau, trùng `Idempotency-Key`, hết hạn đua với hủy. Tiền về đua với hủy và hết hạn nằm ở `PaymentSagaTest`; IPN trùng, giả mạo và hoàn tiền ở `PaymentFlowTest`, `RefundTest`.

## Cache tìm kiếm

`GET /api/v1/properties` được cache 60 giây trong Redis (`CACHE_REDIS_URL`), nên sửa hoặc duyệt listing xong phải chờ tối đa 1 phút mới thấy ở trang tìm kiếm. Điều kiện cache nằm trong `CachedSearchService`; đổi cấu trúc `PropertySearchPage` thì tăng phiên bản trong `KEY_PREFIX`. Theo dõi bằng metric `catalog_search_cache_total` với nhãn `result`:

| `result` | Ý nghĩa |
| --- | --- |
| `hit`, `miss` | Có, không có trong Redis |
| `shared` | Dùng chung kết quả với một request giống hệt đang chạy |
| `skipped` | Không thuộc diện cache |
| `error` | Redis lỗi, tạm đọc thẳng database 5 giây |

## Quy ước

- Mỗi service chia package theo lớp, chỉ tạo package khi có class. Lớp `*Application` nằm ở package gốc để Spring quét được tất cả:
  - `controller`: REST API. `service`: nghiệp vụ, transaction, phân quyền. `repository`: truy cập database.
  - `model`: entity, enum, kiểu nghiệp vụ. `dto`: dữ liệu request và response. `mapper`: chuyển từ model sang dto.
  - `event`: phát và nhận event Kafka. `job`: tác vụ định kỳ. `util`: hàm dùng chung trong service.
  - Riêng `api-gateway` có `config`, `filter`, `error`; `payment-service` có `gateway` cho các cổng thanh toán.
- Class và method để package-private; chỉ mở `public` khi package khác cần dùng.
- Unit test nằm cùng package với class được test, integration test nằm ở package gốc.
- `common` chứa phần dùng chung: lỗi, bảo mật, outbox, dead letter topic. Service nào phát hoặc nhận event thì import `MessagingSupport`.
- Migration của service bắt đầu từ `V2`; `V1` là bảng outbox trong `common`.
- Giới hạn tần suất nằm trong `api-gateway/src/main/resources/application.yml`. Profile `dev` nhân 100; đổi bằng `RATE_LIMIT_MULTIPLIER`.
