# Travel Booking: Tech stack và kiến trúc kỹ thuật

24/12/2026 · [Bản online](https://claude.ai/artifact/Y3ckqrNZ6z4oHgLQEFeLyk)

## Tóm tắt

Hệ thống gồm 6 microservice Spring Boot, giao tiếp bất đồng bộ qua Kafka. PostgreSQL là nơi duy nhất quyết định còn phòng hay hết phòng; Redis chỉ để tăng tốc.

Năm quyết định định hình phần còn lại của tài liệu:

1. **Tồn phòng và booking nằm chung `booking-service`.** Giữ chỗ và tạo booking là một transaction ACID, nên không cần saga cho bước dễ tranh chấp nhất.
2. **Chống bán trùng bằng row lock trên từng đêm** trong PostgreSQL, không dựa vào Redis lock.
3. **Saga kiểu orchestration**, do `booking-service` điều phối, kèm transactional outbox và consumer idempotent.
4. **Cache được xóa bằng event Kafka**, TTL là lưới an toàn. Checkout không bao giờ đọc tồn phòng từ cache.
5. **Keycloak lo đăng nhập, Next.js làm BFF.** Trình duyệt chỉ giữ cookie `httpOnly`, không bao giờ thấy JWT.

Mục tiêu tải lấy từ `04-non-functional-requirements.md`: 10.000 người dùng đồng thời, 500 booking/phút, API P99 ≤ 500 ms, uptime 99,9%. 500 booking/phút chỉ là khoảng 8 booking/giây. Cái khó nằm ở nhiều người tranh cùng một phòng, không phải ở tổng lượng ghi.

## Tech stack

Phiên bản được chọn theo hai tiêu chí: còn được hỗ trợ dài hạn và đã qua ít nhất một bản vá. Vì vậy PostgreSQL dùng 18 thay vì 19.0 vừa ra tháng 11/2026.

| Lớp | Công nghệ | Phiên bản | Vai trò và lý do chọn |
| --- | --- | --- | --- |
| Ngôn ngữ | [Java (Temurin)](https://endoflife.date/eclipse-temurin) | 25 LTS | Virtual threads phục vụ nhiều request chờ I/O mà không cần code reactive |
| Backend | [Spring Boot](https://endoflife.date/spring-boot) | 4.2.1 | Web MVC, Data JPA, Security, Kafka, Actuator |
| Microservice | [Spring Cloud](https://repo1.maven.org/maven2/org/springframework/cloud/spring-cloud-build/5.1.1/spring-cloud-build-5.1.1.pom) | 2026.0.1 | API Gateway; bản này build trên Spring Boot 4.2.1 |
| Chịu lỗi | [Resilience4j](https://repo1.maven.org/maven2/io/github/resilience4j/resilience4j-spring-boot4/maven-metadata.xml) | 2.4.0 | Circuit breaker, retry, timeout khi gọi cổng thanh toán, email, bản đồ |
| Database | [PostgreSQL](https://endoflife.date/postgresql) | 18.7 | Nguồn dữ liệu chuẩn; mỗi service một database riêng; Flyway quản lý migration |
| Cache | [Redis](https://endoflife.date/redis) | 8.12.2 | Cache, session của BFF, rate limit |
| Message broker | [Apache Kafka](https://endoflife.date/apache-kafka) | 4.3.2 | Event và command của saga, xóa cache, đồng bộ search |
| Tìm kiếm | [Elasticsearch](https://endoflife.date/elasticsearch) | 9.5.9 | Lọc nhiều tiêu chí, tìm theo tọa độ, gõ không dấu vẫn ra kết quả có dấu |
| Định danh | [Keycloak](https://endoflife.date/keycloak) | 26.8.4 | OAuth2/OIDC, Google/Facebook, PKCE, TOTP, khóa tài khoản khi dò mật khẩu |
| Frontend | [Next.js](https://endoflife.date/nextjs) | 16.5.3 | SSR cho SEO, cache theo tag, đóng vai trò BFF |
| UI | [React](https://endoflife.date/react) | 19.3.1 | Kèm TypeScript, Tailwind CSS, TanStack Query, React Hook Form và Zod |
| Runtime frontend | [Node.js](https://endoflife.date/nodejs) | 26 LTS | Chạy Next.js |
| Giám sát | OpenTelemetry, Prometheus, Grafana, Loki, Tempo | Bản ổn định mới nhất | Metrics, log và trace liên kết với nhau bằng `traceId` |
| Hạ tầng | Docker Compose, Kubernetes, GitHub Actions | Theo nhà cung cấp cloud | Compose cho máy dev, Kubernetes cho staging và production |

Elasticsearch và Keycloak không nằm trong danh sách công nghệ ban đầu. Elasticsearch đã được nhắc trong NFR-SC04. Keycloak được thêm để không phải tự viết đăng nhập, MFA và quản lý token.

Ảnh property lưu ở object storage tương thích S3 và phân phối qua CDN có điểm hiện diện tại Việt Nam (NFR-SC05).

## Kiến trúc tổng thể

Mọi request đi qua Next.js và API Gateway; các service không đọc database của nhau.

```mermaid
flowchart TB
    browser["Trình duyệt<br/>Client, Supplier, Staff"] -->|cookie| next["Next.js<br/>SSR và BFF"]
    next -->|JWT| gw["API Gateway<br/>Kiểm tra JWT, rate limit"]
    next --> redis[("Redis<br/>Session, cache")]
    next --> kc["Keycloak<br/>Đăng nhập, MFA, cấp token"]
    gw -->|REST| services
    subgraph services["6 microservice Spring Boot"]
        user["user<br/>Hồ sơ khách, supplier, staff<br/>PostgreSQL"]
        catalog["catalog<br/>Property, ảnh, duyệt listing<br/>PostgreSQL"]
        search["search<br/>Tìm kiếm, lọc, gợi ý địa điểm<br/>Elasticsearch"]
        notification["notification<br/>Email, push, in-app<br/>PostgreSQL"]
        booking["booking<br/>Tồn phòng, giá, điều phối saga<br/>PostgreSQL"]
        payment["payment<br/>Thu, hoàn tiền, sổ cái, payout<br/>PostgreSQL"]
    end
    services -->|cache| redis
    payment --> pay["Cổng thanh toán<br/>VNPay, MoMo, thẻ"]
    pay -->|webhook| gw
    services <-->|"phát qua outbox, nhận idempotent"| kafka[["Kafka: event nghiệp vụ và command của saga"]]
    style booking stroke-width:3px
```

`booking-service` có viền đậm vì đây là nơi tranh chấp phòng xảy ra và là nơi điều phối saga.

### Ranh giới service

| Service | Sở hữu dữ liệu | Event phát ra |
| --- | --- | --- |
| `user-service` | Hồ sơ khách, hồ sơ pháp lý supplier, phân quyền staff | `SupplierApproved`, `SupplierSuspended` |
| `catalog-service` | Property, loại phòng, ảnh, tiện nghi, chính sách hủy, duyệt listing | `PropertyUpdated`, `RoomTypeUpdated` |
| `booking-service` | Tồn phòng và giá theo đêm, booking, coupon, trạng thái saga | `BookingCreated`, `BookingConfirmed`, `BookingCancelled`, `InventoryChanged` |
| `payment-service` | Giao dịch, hoàn tiền, sổ cái escrow, payout | `PaymentCompleted`, `RefundCompleted` |
| `search-service` | Bản sao phục vụ đọc trong Elasticsearch, dựng lại được từ event | Không phát |
| `notification-service` | Template, lịch sử gửi, lịch retry | Không phát |

Review và dispute tách thành service riêng ở Phase 2, khi hai tính năng này vào phạm vi.

### Quy tắc giao tiếp

- **REST đồng bộ** chỉ dùng khi người dùng đang chờ kết quả. Giữa các service chỉ có một lời gọi loại này: `payment-service` hỏi `booking-service` số tiền và hạn giữ chỗ.
- **Kafka** dùng cho mọi việc còn lại. Notification hay search ngừng chạy thì đặt phòng vẫn hoạt động.
- **Snapshot thay vì gọi chéo:** `booking-service` lưu sẵn tên phòng, giá và chính sách hủy tại thời điểm đặt.
- **Schema event** được đánh phiên bản và chỉ thêm field tùy chọn, để consumer cũ không hỏng.

## Saga đặt phòng

`booking-service` giữ trạng thái saga trong bảng `saga_instance` và ra lệnh cho các service khác qua Kafka. Chọn orchestration thay vì choreography vì luồng có timeout và hoàn tiền: nhìn một bảng là biết booking đang kẹt ở đâu.

```mermaid
flowchart TB
    hold["Giữ chỗ, tạo booking pending<br/>booking · một transaction"] --> pay["Khách thanh toán<br/>payment · được thử lại trong 15 phút"]
    pay -->|PaymentCompleted| check{"Booking còn pending?<br/>booking · UPDATE có điều kiện"}
    pay -->|quá 15 phút| expire["Hủy booking, nhả phòng<br/>chưa thu tiền"]
    check -->|"không: tiền về trễ"| refund["Hoàn tiền 100%<br/>payment · retry, lỗi thì báo staff"]
    check -->|"có, Instant confirm"| ok["Booking confirmed<br/>notification gửi email và push"]
    check -->|"có, Manual confirm"| supplier["Chờ supplier xác nhận<br/>booking · tối đa 24 giờ"]
    supplier -->|đồng ý| ok
    supplier -->|"từ chối, quá hạn"| reject["Hủy booking, nhả phòng<br/>đã thu tiền"]
    reject --> refund
    style ok stroke-width:3px
```

Viền đậm là kết quả thành công; các ô "Hủy booking" và "Hoàn tiền" là bước bù trừ. Điểm không thể quay lại là lúc cổng thanh toán đã thu tiền.

### Không mất và không xử lý trùng event

- **Transactional outbox:** event được ghi vào bảng `outbox` trong cùng transaction với thay đổi nghiệp vụ. Không có trường hợp booking đã lưu mà event bị mất.
- **Publisher:** một tiến trình đọc `outbox` theo thứ tự và gửi lên Kafka. Chỉ một instance chạy tại một thời điểm để giữ thứ tự; chuyển sang Debezium khi polling không còn đáp ứng.
- **Consumer idempotent:** mỗi consumer ghi `event_id` vào bảng `processed_event` trong cùng transaction với phần xử lý. Event đến lần hai bị bỏ qua.
- **Thứ tự:** key của message là `bookingId`, nên mọi event của một booking nằm cùng partition.
- **Lỗi:** retry với thời gian chờ tăng dần, sau đó chuyển vào dead letter topic kèm cảnh báo. Lệnh hoàn tiền thất bại phải có staff xử lý, không được bỏ qua.

### Timeout và đối soát

- **Hết hạn giữ chỗ:** job chạy mỗi 10 giây, tìm booking `pending` có `expires_at` đã qua. Không dùng sự kiện hết hạn key của Redis vì sự kiện đó có thể mất.
- **Hạn trên cổng thanh toán** đặt bằng `expires_at` của booking, để hạn chế tiền về sau khi phòng đã nhả.
- **Webhook bị mất:** job đối soát hỏi lại cổng thanh toán với mọi giao dịch chưa có kết quả sau 5 phút.
- **Webhook hợp lệ** phải đúng chữ ký, đúng số tiền và đúng mã đơn. Kết quả thanh toán không lấy từ trang redirect của trình duyệt.

### Cấu hình Kafka

| Cấu hình | Giá trị | Mục đích |
| --- | --- | --- |
| Broker / replication factor | 3 / 3 | Mất một broker vẫn chạy |
| `min.insync.replicas` với `acks=all` | 2 | Không mất message đã xác nhận |
| `enable.idempotence` | `true` | Producer retry không tạo message trùng |
| `enable.auto.commit` | `false` | Chỉ commit offset sau khi xử lý xong |
| Số partition mỗi topic | 12 | Tối đa 12 consumer song song trong một group |

## Concurrency và race condition

Tồn phòng được lưu theo từng đêm, và mỗi lần giữ chỗ phải khóa đúng các đêm đó trong PostgreSQL. Hai khách đặt trùng dù chỉ một đêm cũng sẽ xếp hàng chờ nhau.

### Giữ chỗ

```sql
CREATE TABLE room_inventory (
  room_type_id bigint  NOT NULL,
  stay_date    date    NOT NULL,
  total        int     NOT NULL,
  held         int     NOT NULL DEFAULT 0,   -- đang giữ, chưa trả tiền
  booked       int     NOT NULL DEFAULT 0,   -- đã trả tiền
  blocked      boolean NOT NULL DEFAULT false,
  price        bigint  NOT NULL,
  PRIMARY KEY (room_type_id, stay_date),
  CHECK (held >= 0 AND booked >= 0 AND held + booked <= total)
);

BEGIN;
SET LOCAL lock_timeout = '2s';

-- 1. Khóa các đêm theo thứ tự ngày để không deadlock
SELECT 1 FROM room_inventory
 WHERE room_type_id = :roomTypeId
   AND stay_date >= :checkIn AND stay_date < :checkOut
 ORDER BY stay_date
   FOR UPDATE;

-- 2. Chỉ trừ những đêm còn đủ phòng
UPDATE room_inventory SET held = held + :qty
 WHERE room_type_id = :roomTypeId
   AND stay_date >= :checkIn AND stay_date < :checkOut
   AND NOT blocked
   AND total - held - booked >= :qty;

-- 3. Số dòng cập nhật khác số đêm: ROLLBACK, trả HTTP 409 "Hết phòng"
-- 4. INSERT booking (pending, expires_at = now() + 15 phút) và INSERT outbox
COMMIT;
```

Bước 1 và 2 đã được chạy thử trên PostgreSQL 14: 300 yêu cầu, 60 luồng song song, tranh 3 phòng với các khoảng ngày chồng nhau. Không đêm nào bị bán vượt và không có deadlock. Cần chạy lại trên PostgreSQL 18 trong bộ integration test.

Transaction này không được gọi cổng thanh toán hay service khác, vì như vậy sẽ giữ khóa quá lâu.

Khi thanh toán xong, `booking-service` chuyển số phòng từ `held` sang `booked` trong cùng transaction với việc đổi trạng thái booking. Khi hủy hoặc hết hạn thì trừ lại đúng cột tương ứng.

### Vì sao không dựa vào Redis lock

Quy tắc 6.2 trong `05-business-rules.md` dùng key `lock:avail:{room_type_id}:{checkin}:{checkout}`. Cách này có hai lỗ hổng:

- **Khoảng ngày chồng nhau không khóa nhau.** Đặt 20–23/01 và đặt 21–24/01 tạo ra hai key khác nhau, nên cả hai cùng đi tiếp.
- **Khóa hết hạn giữa chừng.** Nếu xử lý lâu hơn 30 giây, người thứ hai lấy được khóa. Lệnh `DEL` của người thứ nhất sau đó còn xóa nhầm khóa của người thứ hai.

Row lock không gặp hai vấn đề này. Redis chỉ nên thêm sau, để chặn bớt lưu lượng vào một phòng quá nóng, không phải để bảo đảm tính đúng.

### Các race condition khác

| Tình huống | Hậu quả nếu bỏ qua | Cách xử lý |
| --- | --- | --- |
| Khách bấm đặt hai lần, hoặc mạng lỗi rồi gửi lại | Hai booking cho một lần đặt | Header `Idempotency-Key`, ràng buộc unique `(user_id, idempotency_key)`; lần sau trả lại kết quả cũ |
| Cổng thanh toán gửi webhook nhiều lần | Ghi nhận tiền hai lần | Unique `(gateway, gateway_txn_id)` |
| Tiền về đúng lúc booking hết hạn | Vừa hủy vừa xác nhận | Cả hai bên chạy `UPDATE … WHERE status = 'pending'`; chỉ một bên cập nhật được, bên thanh toán thua thì hoàn tiền |
| Khách hủy đúng lúc supplier xác nhận | Trạng thái sai | Cùng cách trên: chuyển trạng thái có điều kiện |
| Hai người cùng sửa một property | Mất thay đổi của người lưu trước | Optimistic lock bằng `@Version`, trả HTTP 409 để tải lại |
| Supplier giảm số phòng khi đang có khách đặt | Bán vượt | Ràng buộc `CHECK` từ chối nếu `total` nhỏ hơn số đã giữ và đã đặt |
| Nhiều người dùng lượt coupon cuối | Vượt giới hạn | `UPDATE coupon SET used = used + 1 WHERE id = :id AND used < max_uses` |
| Job payout chạy trùng | Trả tiền supplier hai lần | Unique `booking_id` trong bảng `payout_item`; ShedLock chỉ để tránh chạy thừa |
| Hai yêu cầu hoàn tiền cho một booking | Hoàn quá số đã thu | Khóa dòng `payment`, kiểm tra tổng đã hoàn không vượt số đã thu |

Nguyên tắc chung: ràng buộc trong database là lớp bảo vệ cuối cùng. Lock phân tán và job scheduler chỉ giúp giảm việc thừa.

## Caching và invalidate cache

Service dùng cache-aside: đọc Redis trước, không có thì đọc database rồi ghi lại. Khi dữ liệu đổi thì xóa key, không ghi đè. Mục tiêu hit rate là 80% trở lên (NFR-SC03).

### Cache cái gì, ở đâu, bao lâu

| Dữ liệu | Nơi cache | TTL | Xóa khi |
| --- | --- | --- | --- |
| Ảnh, JS, CSS | CDN | 1 năm | Không cần xóa: tên file chứa hash |
| Trang chi tiết property (phần tĩnh) | Next.js, tag `property:{id}` | 1 giờ | `PropertyUpdated`, `RoomTypeUpdated` |
| Property và loại phòng | Redis `catalog:property:{id}` | 30 phút | `PropertyUpdated`, `RoomTypeUpdated`, `SupplierSuspended` |
| Kết quả tìm kiếm (đã làm) | Redis `search:v1:{hash bộ lọc}` | 60 giây | Tự hết hạn |
| Gợi ý địa điểm | Redis `suggest:{từ khóa}` | 24 giờ | Tự hết hạn |
| Lịch giá để xem | Redis `calendar:{roomTypeId}:{tháng}` | 60 giây | `InventoryChanged` |
| Tiện nghi, mức commission | Caffeine trong từng instance | 5 phút | Tự hết hạn |
| Session của BFF | Redis `session:{id}` | 30 phút, gia hạn khi hoạt động | Đăng xuất, đổi mật khẩu, khóa tài khoản |

**Kết quả tìm kiếm** chỉ được cache khi `size=12`, trang 1–5, không có từ khóa và khoảng giá, kết quả không quá 100 KB. Các giới hạn này giữ số key và bộ nhớ trong tầm kiểm soát, xem `CachedSearchService`. Không xóa theo event vì một property nằm trong rất nhiều kết quả.

**Không cache:** tồn phòng và giá khi checkout, trạng thái thanh toán, số dư payout, kết quả kiểm tra quyền sở hữu.

### Luồng xóa cache

1. Service ghi database và ghi event vào `outbox` trong cùng một transaction.
2. Event lên Kafka sau khi transaction đã commit.
3. Service sở hữu cache nhận event và xóa key Redis.
4. Một consumer gọi route handler nội bộ của Next.js để chạy [`revalidateTag('property:{id}', { expire: 0 })`](https://nextjs.org/docs/app/api-reference/functions/revalidateTag). Request kế tiếp sẽ lấy dữ liệu mới.
5. Nếu event bị trễ, TTL giới hạn thời gian hiển thị dữ liệu cũ.

Khi chạy nhiều instance Next.js, cache mặc định nằm riêng trong từng tiến trình. Cần cấu hình [`cacheHandlers`](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheHandlers) dùng Redis, nếu không lệnh xóa chỉ có tác dụng trên một instance.

### Các lỗi cache cần phòng

| Vấn đề | Cách phòng |
| --- | --- |
| Ghi lại dữ liệu cũ sau khi đã xóa key | Lưu kèm `version`; Lua script chỉ ghi khi version mới hơn, và giữ lại version gần nhất sau khi xóa |
| Key nóng hết hạn, hàng nghìn request dồn vào database | Chỉ một request được nạp lại, các request khác nhận bản cũ trong lúc chờ |
| Nhiều key hết hạn cùng lúc | Cộng ngẫu nhiên 10% vào TTL |
| Liên tục hỏi ID không tồn tại | Cache kết quả rỗng trong 30 giây |
| Redis ngừng hoạt động | Timeout 100 ms rồi đọc thẳng database, có circuit breaker và giới hạn số request |
| Elasticsearch ngừng hoạt động | Giữ bản sao kết quả tìm kiếm thêm 3 phút để trả tạm, tổng tuổi không quá 5 phút (NFR-R07) |

Session và cache dùng hai Redis riêng. Cache được phép tự loại key khi đầy bộ nhớ, còn session thì không (`noeviction`).

Redis cache còn giữ bộ đếm giới hạn tần suất của gateway (15 phút), nên dùng `volatile-ttl`: key sắp hết hạn bị xóa trước, tức cache tìm kiếm mất trước bộ đếm. Khi thêm cache có TTL từ 15 phút trở lên thì phải tách bộ đếm sang Redis riêng.

## Authentication và authorization

Keycloak xác thực người dùng, gateway kiểm tra token, còn từng service tự quyết định ai được làm gì trên dữ liệu của mình.

### Đăng nhập

1. Người dùng bấm đăng nhập, Next.js chuyển sang Keycloak theo Authorization Code + PKCE. Google và Facebook được cấu hình trong Keycloak.
2. Keycloak kiểm tra mật khẩu và MFA, trả code về cho Next.js. MFA bắt buộc với Staff và Admin.
3. Next.js đổi code lấy access token (15 phút, RS256) và refresh token, rồi lưu cả hai trong session Redis.
4. Trình duyệt chỉ nhận cookie session `HttpOnly; Secure; SameSite=Lax`.
5. Khi gọi API, Next.js gắn access token vào request và tự làm mới khi sắp hết hạn. Refresh token được xoay vòng sau mỗi lần dùng.

`SameSite=Lax` là bắt buộc. Với `Strict`, khách quay về từ cổng thanh toán sẽ bị mất phiên đăng nhập. Mọi request thay đổi dữ liệu còn phải có CSRF token.

**Thu hồi phiên:** đổi mật khẩu hoặc khóa tài khoản sẽ xóa session Redis và session Keycloak, nên web bị đăng xuất ngay. Nếu sau này có mobile app gọi thẳng gateway, access token đã cấp vẫn dùng được tối đa 15 phút. API thanh toán, payout và quản trị vì vậy cần kiểm tra thêm danh sách token bị thu hồi.

### Phân quyền theo ba lớp

| Lớp | Kiểm tra | Ví dụ |
| --- | --- | --- |
| API Gateway | Chữ ký, `iss`, `aud`, hạn token; vai trò theo nhóm đường dẫn | `/admin/**` chỉ nhận Staff và Admin |
| Service, theo quyền | `@PreAuthorize` với quyền cụ thể, không kiểm tra tên vai trò | `payout:trigger` chỉ Finance và Admin có |
| Service, theo dữ liệu | Chủ sở hữu và hạn mức | Supplier chỉ sửa property của mình; Customer Support chỉ duyệt hoàn tiền đến 2.000.000₫ |

- Câu truy vấn luôn kèm chủ sở hữu, ví dụ `WHERE id = :id AND supplier_id = :supplierId`. Không tìm thấy thì trả 404 để không lộ ID có tồn tại.
- Bảng quyền trong `03-staff-requirements.md` được chuyển thành danh sách quyền gán cho 5 vai trò staff. Ẩn nút trên giao diện chỉ để dễ dùng, không thay cho kiểm tra ở API.
- `payment-service` gọi `booking-service` bằng token của khách, nên quyền sở hữu booking được kiểm tra ở một chỗ. Lời gọi không gắn với khách nào mới dùng token riêng (client credentials). Network policy chặn truy cập trực tiếp từ ngoài vào service.

### Bảo vệ dữ liệu

- **Thẻ thanh toán:** nhập trên trang của cổng thanh toán, hệ thống chỉ lưu token.
- **CCCD và tài khoản ngân hàng:** mã hóa AES-256 ở tầng ứng dụng, khóa nằm trong dịch vụ quản lý khóa.
- **Rate limit:** gateway đếm bằng Redis theo bảng trong NFR; tạo booking giới hạn 10 lần mỗi 15 phút cho một người dùng.
- **Audit log:** mọi hành động tài chính và quản trị ghi vào bảng chỉ được thêm. Tài khoản database của ứng dụng không có quyền `UPDATE` và `DELETE` trên bảng này.

## Tối ưu performance backend

Đa số request là đọc, nên phần lớn tải phải dừng ở CDN, Redis và Elasticsearch trước khi tới PostgreSQL. Ước tính khi 10.000 người dùng cùng lúc, mỗi người gửi một request mỗi 10 giây, gateway nhận khoảng 1.000 request/giây. Con số này là giả định, cần đo lại bằng load test.

### Database

- **Index theo truy vấn thật:** `booking (client_id, created_at DESC)`, `booking (supplier_id, status, check_in)` và index một phần cho job hết hạn: `booking (expires_at) WHERE status = 'pending'`.
- **Phân trang bằng keyset** (`WHERE created_at < :cursor`), không dùng `OFFSET` với danh sách dài.
- **Tránh N+1:** dùng projection hoặc `JOIN FETCH`, tắt `spring.jpa.open-in-view`.
- **Read replica** chỉ phục vụ báo cáo và danh sách của staff. Checkout luôn đọc database chính vì replica có độ trễ.
- **Lưu tiền bằng `bigint`** đơn vị đồng, không dùng số thực.

### Spring Boot

- **Virtual threads** bật bằng `spring.threads.virtual.enabled=true`. Khi đó giới hạn thật là connection pool, không phải số thread.
- **HikariCP** bắt đầu với 20 kết nối mỗi instance và `connectionTimeout` 2 giây. Tổng kết nối của mọi instance phải nhỏ hơn `max_connections`; thêm PgBouncer khi vượt.
- **Mọi lời gọi ra ngoài** có timeout. Circuit breaker ngắt khi tỷ lệ lỗi vượt 50% trong 1 phút (NFR-R08).
- **Retry chỉ dành cho thao tác idempotent**, tối đa 3 lần, thời gian chờ tăng dần và có ngẫu nhiên.

### Khi nhiều người tranh cùng một phòng

Các request cho cùng loại phòng và ngày phải lần lượt chờ khóa. Giữ transaction dưới 20 ms thì mỗi loại phòng xử lý được khoảng 50 lượt giữ chỗ mỗi giây. `lock_timeout` 2 giây giúp request chờ quá lâu trả lỗi sớm, thay vì chiếm hết connection pool.

## Frontend

Một ứng dụng Next.js dùng App Router phục vụ cả ba khu vực `/`, `/supplier` và `/admin`. Mặc định là Server Component; chỉ phần cần tương tác mới là Client Component.

| Trang | Cách render | Dữ liệu cần mới |
| --- | --- | --- |
| Trang chủ | Tĩnh, cache theo tag | Banner và địa điểm nổi bật, xóa cache khi staff sửa |
| Kết quả tìm kiếm | SSR, stream từng phần | Bản đồ và bộ lọc chạy ở client, trạng thái lọc nằm trên URL |
| Chi tiết property | Phần khung cache theo tag | Lịch, giá và số phòng còn tải riêng qua `Suspense` |
| Checkout | Động, không cache | Giá và thời hạn giữ chỗ luôn lấy từ server |
| Booking của tôi | Động theo người dùng | TanStack Query, làm mới khi quay lại tab |
| Supplier và Admin | Chủ yếu chạy ở client | TanStack Query, bảng dài dùng virtual scroll |

### Xử lý ở checkout

- **Đồng hồ đếm ngược** tính từ `expiresAt` do server trả về, không tự đếm 15 phút ở trình duyệt.
- **Nút đặt phòng** bị khóa khi đang gửi. `Idempotency-Key` được tạo một lần cho mỗi lần checkout và giữ nguyên khi gửi lại.
- **Sau khi quay về từ cổng thanh toán**, trang hỏi trạng thái booking mỗi 2 giây và chỉ báo thành công khi server xác nhận.
- **Lỗi 409** hiển thị “Phòng vừa hết” kèm gợi ý ngày hoặc loại phòng khác.
- **Không dùng optimistic update** cho đặt phòng và thanh toán. Wishlist thì dùng được.

### Tốc độ tải trang

Mục tiêu là LCP dưới 2 giây và FCP dưới 1,5 giây trên 4G (NFR-P01, NFR-U02).

- Ảnh dùng `next/image` với AVIF hoặc WebP, khai báo kích thước để trang không bị giật. Ảnh bìa được tải ưu tiên.
- Bản đồ và thư viện ảnh chỉ tải khi cần, bằng `next/dynamic`.
- Ô gợi ý địa điểm chờ 200 ms sau lần gõ cuối và hủy request cũ, để kết quả cũ không ghi đè kết quả mới.
- CI chặn merge khi dung lượng JavaScript vượt ngân sách đã đặt.

## Vận hành và kiểm thử

### Giám sát

Mỗi request mang một `traceId` từ Next.js qua gateway, các service và cả header của message Kafka. Ngoài chỉ số trong NFR, cần cảnh báo thêm bốn dấu hiệu riêng của kiến trúc này:

| Chỉ số | Ngưỡng cảnh báo | Ý nghĩa |
| --- | --- | --- |
| Tuổi của event cũ nhất trong `outbox` | Trên 30 giây | Publisher dừng, saga không tiến triển |
| Consumer lag | Tăng liên tục 5 phút | Service nhận xử lý không kịp |
| Message trong dead letter topic | Từ 1 trở lên | Có event cần người xử lý |
| Booking `pending` quá hạn trên 2 phút | Từ 1 trở lên | Job nhả phòng không chạy |

### Kiểm thử

- **Integration test** chạy với PostgreSQL, Redis và Kafka thật qua Testcontainers.
- **Test tranh chấp:** 100 luồng đặt phòng cuối cùng, đúng một luồng thành công. Chạy trong CI ở mỗi lần merge.
- **Test saga:** gửi event trùng, tắt service giữa chừng, webhook đến trễ. Kết quả cuối phải đúng về cả phòng lẫn tiền.
- **Contract test** cho REST API và schema event giữa các service.
- **Load test** bằng k6: 10.000 người dùng đồng thời và 500 booking/phút, dồn 20% số booking vào một loại phòng.

### Triển khai và phục hồi

- Mỗi service có pipeline riêng: build, test, quét lỗ hổng, triển khai rolling update.
- Migration database phải tương thích ngược: thêm cột trước, xóa cột ở lần phát hành sau.
- Khi tắt instance, service ngừng nhận request mới và xử lý xong request đang chạy.
- PostgreSQL lưu WAL liên tục ngoài bản full backup hàng ngày, để mất tối đa vài phút dữ liệu thay vì 1 giờ. Diễn tập phục hồi mỗi quý.

## Thứ tự triển khai MVP

Làm phần rủi ro nhất trước: giữ chỗ và thanh toán. Mỗi bước chỉ xong khi đạt điều kiện kèm theo.

1. **Nền tảng:** monorepo, Docker Compose, CI, gateway, Keycloak, giám sát. Xong khi đăng nhập được và thấy một trace đi hết hệ thống.
2. **Catalog và tồn phòng:** property, loại phòng, lịch giá, duyệt listing. Xong khi supplier tạo được phòng và chặn được ngày.
3. **Đặt phòng:** giữ chỗ, hết hạn, idempotency, outbox. Xong khi test tranh chấp 100 luồng đạt.
4. **Thanh toán và saga:** một cổng thanh toán trước, webhook, hoàn tiền, đối soát. Xong khi mọi test saga đạt.
5. **Tìm kiếm và cache:** Elasticsearch, Redis, xóa cache qua Kafka. Xong khi tìm kiếm P95 dưới 3 giây.
6. **Thông báo và portal staff:** email, in-app, màn hình duyệt. Xong khi email xác nhận đến trong 2 phút.
7. **Trước khi mở cửa:** load test, kiểm tra bảo mật, diễn tập phục hồi.

## Các điểm cần chốt

Bốn điểm đầu là mâu thuẫn hoặc thiếu sót trong bộ requirements hiện tại và ảnh hưởng trực tiếp tới việc bán trùng phòng.

| Vấn đề | Đề xuất |
| --- | --- |
| Công thức phòng trống (mục 6.1) chỉ trừ `confirmed` và `checked_in`, bỏ sót phòng đang giữ và đang chờ supplier | Tính theo bảng `room_inventory`: `total - held - booked` |
| Redis lock (mục 6.2) không chặn được hai khoảng ngày chồng nhau | Thay bằng row lock theo từng đêm |
| Trạng thái `pending_supplier` có trong luồng 1.2 nhưng thiếu trong bảng trạng thái 1.1 | Bổ sung vào bảng, tính là đã chiếm phòng |
| Thanh toán lỗi: C-US02 ghi phòng không được giữ, mục 1.3 ghi giữ 15 phút | Vẫn giữ đến hết 15 phút để khách thử lại |
| Tự đăng xuất sau 30 phút nhưng Remember me kéo dài 30 ngày | 30 phút cho Supplier và Staff; Client chọn Remember me thì 30 ngày |
| Giới hạn 100 request/IP mỗi 15 phút cho trang công khai quá thấp, vì nhiều người dùng mạng di động chung một IP | Nâng lên khoảng 1.000, và gateway phải nhận đúng IP thật của khách |
| Instant hay Manual confirm đặt ở cấp nào (OQ-S01) | Theo từng property |
| MFA qua SMS và captcha sau 3 lần sai có thể cần extension cho Keycloak | MVP dùng TOTP; thử captcha ở bước 1 |
| NFR-S15 trích Nghị định 13/2023, trong khi [Luật 91/2025/QH15](https://hatinh.gov.vn/vi/bai-viet/luat-bao-ve-du-lieu-ca-nhan-chinh-thuc-co-hieu-luc-thi-hanh-tu-ngay-112026) đã có hiệu lực từ 01/01/2026 | Nhờ pháp chế rà soát và cập nhật yêu cầu |
| Nhà cung cấp cloud và cổng thanh toán đầu tiên chưa được chọn | Cần quyết định trước bước 1 và bước 4 |
