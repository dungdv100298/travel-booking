# Thiết kế luồng thanh toán

29/12/2026 · **Đã duyệt; đợt 1 đã có code, đợt 2 đến 4 chưa** · Chi tiết hóa mục "Saga đặt phòng" trong [tech-stack.md](tech-stack.md)

## Tóm tắt

- `booking-service` điều phối. `payment-service` chỉ thu tiền, hoàn tiền và báo kết quả.
- Khách trả tiền trên trang của VNPay. Chỉ tin kết quả từ IPN (VNPay gọi thẳng server) hoặc từ API truy vấn, không tin trang redirect.
- Tiền đã thu thì chỉ có hai kết cục: booking được giữ, hoặc tiền được hoàn. Không có trạng thái "mất tiền mà không có phòng".

## Luồng chính

```mermaid
sequenceDiagram
    actor K as Khách
    participant W as Next.js
    participant P as payment-service
    participant B as booking-service
    participant V as VNPay

    K->>W: Đặt phòng
    W->>B: POST /bookings
    B-->>W: Booking PENDING, giữ phòng 15 phút
    K->>W: Bấm Thanh toán
    W->>P: POST /payments
    P->>B: GET /bookings/{id} (token của khách)
    B-->>P: Trạng thái, số tiền, expiresAt
    P-->>W: redirectUrl đã ký
    W->>V: Chuyển trình duyệt sang VNPay
    K->>V: Trả tiền
    V->>P: IPN (qua api-gateway)
    P->>P: Kiểm tra chữ ký, mã đơn, số tiền
    P-->>V: RspCode 00
    P-)B: PaymentCompleted (Kafka)
    B->>B: held sang booked, đổi trạng thái
    V-->>W: Đưa khách về /checkout/{bookingId}
    loop Mỗi 2 giây
        W->>B: GET /bookings/{id}
    end
    W-->>K: Đặt phòng thành công
```

Lời gọi REST từ trình duyệt đều đi qua BFF và `api-gateway`, sơ đồ lược bớt cho gọn.

## Trạng thái booking

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> CONFIRMED: đã trả tiền, property INSTANT
    PENDING --> PENDING_SUPPLIER: đã trả tiền, property MANUAL
    PENDING --> CANCELLED: khách hủy hoặc hết hạn
    PENDING_SUPPLIER --> CONFIRMED: supplier đồng ý
    PENDING_SUPPLIER --> CANCELLED: từ chối hoặc quá hạn
    CONFIRMED --> CANCELLED: khách hủy theo chính sách
    CANCELLED --> REFUNDED: đã hoàn tiền
```

| Chuyển trạng thái | Tồn phòng (cùng transaction) | Phát ra |
| --- | --- | --- |
| `PENDING` → `CONFIRMED` | `held` → `booked` | `BookingConfirmed` |
| `PENDING` → `PENDING_SUPPLIER` | `held` → `booked` | `BookingAwaitingSupplier` |
| `PENDING` → `CANCELLED` | trừ `held` (đã có) | `BookingCancelled` |
| `PENDING_SUPPLIER` → `CONFIRMED` | không đổi | `BookingConfirmed` |
| `PENDING_SUPPLIER`, `CONFIRMED` → `CANCELLED` | trừ `booked` | `BookingCancelled`, và `RefundRequested` nếu số tiền hoàn > 0 |
| `CANCELLED` → `REFUNDED` | không đổi | không phát |

Mọi chuyển trạng thái là `UPDATE … WHERE status = <trạng thái cũ>`, giống `cancelPending` hiện có. Hai bên đua nhau thì chỉ một bên cập nhật được.

## Các nhánh lỗi

| Tình huống | Xử lý |
| --- | --- |
| Thẻ bị từ chối, khách bấm hủy ở VNPay | Lần trả này thành `FAILED`, booking vẫn `PENDING`. Khách thử lại đến hết giờ giữ chỗ |
| Khách không trả tiền | `HoldExpiryJob` hủy booking như hiện nay |
| **Tiền về khi booking đã hủy** | `booking-service` không đổi được trạng thái, gửi `RefundRequested` 100% |
| Khách mở hai tab và trả tiền cả hai | Lần đầu được ghi nhận. Lần sau `payment-service` tự hoàn, không cần hỏi booking |
| IPN gửi lặp | Lần trả đã `SUCCEEDED` thì trả `02`, không phát thêm event |
| IPN sai chữ ký, sai mã đơn, sai số tiền | Trả `97`, `01`, `04`; không đổi trạng thái. Sai số tiền thì cảnh báo cho staff |
| IPN bị mất | Job đối soát hỏi VNPay bằng `querydr` |
| IPN báo thành công sau khi đã ghi `FAILED` hoặc `EXPIRED` | Vẫn chuyển sang `SUCCEEDED`: tiền đã thu luôn được ghi nhận |
| Supplier từ chối hoặc không trả lời | Hủy booking, hoàn 100% gồm cả phí dịch vụ |
| Hoàn tiền lỗi rõ ràng | Thử lại với thời gian chờ tăng dần, tối đa 5 lần, rồi chuyển `MANUAL_REVIEW` và cảnh báo |
| Hoàn tiền bị timeout, **không biết đã hoàn chưa** | Không gửi lại ngay. Hỏi `querydr` trước; vẫn không rõ thì chuyển `MANUAL_REVIEW` |

Dòng cuối quan trọng vì VNPay chỉ yêu cầu `vnp_RequestId` không trùng *trong ngày*, nên mã này không đủ để chống hoàn hai lần.

### Khoảng đệm khi hết giờ

Khách trả tiền ở phút 14:58 thì IPN có thể đến sau phút 15:00. Nếu nhả phòng đúng phút 15, khách làm đúng hạn vẫn mất phòng.

| Thời điểm | Việc xảy ra |
| --- | --- |
| `expiresAt` − 1 phút | Không cho tạo lần trả tiền mới |
| `expiresAt` | Đồng hồ về 0, VNPay ngừng nhận tiền (`vnp_ExpireDate`) |
| `expiresAt` + 30 giây | Đối soát các lần trả còn treo |
| `expiresAt` + 2 phút | `HoldExpiryJob` nhả phòng |

`PaymentCompleted` đến khi booking còn `PENDING` thì luôn được nhận, kể cả đã qua `expiresAt`. Ngưỡng của chỉ số `booking.pending.overdue` phải tăng từ 2 lên 4 phút, nếu không sẽ báo động giả.

## API

| API | Ai gọi | Ghi chú |
| --- | --- | --- |
| `POST /api/v1/payments` | Khách | Header `Idempotency-Key`; body `{bookingId, method}`, đợt 1 chỉ có `SIMULATOR`; trả `redirectUrl`, `expiresAt` |
| `GET /api/v1/payments?bookingId=` | Khách | Kết quả lần trả gần nhất, lý do lỗi, tiến độ hoàn tiền |
| `GET /api/v1/payments/webhooks/vnpay` | VNPay | Công khai, xác thực bằng chữ ký HMAC-SHA512 |
| `GET /api/v1/supplier/bookings` | Supplier | Danh sách chờ xác nhận |
| `POST /api/v1/supplier/bookings/{id}/confirm` | Supplier | |
| `POST /api/v1/supplier/bookings/{id}/reject` | Supplier | Body `{reason}` |

Lỗi `409` của `POST /payments`: `BOOKING_NOT_PAYABLE` (đã hủy, hết giờ) và `ALREADY_PAID`. Số tiền luôn lấy từ `booking-service`, không nhận từ trình duyệt.

**Gọi `booking-service` bằng token của khách.** API `GET /bookings/{id}` hiện có đã trả đủ số tiền, hạn giữ chỗ và tự kiểm tra chủ sở hữu, nên không cần API nội bộ mới. Cách này khác `tech-stack.md`, vốn đề xuất token riêng cho service.

## Event

Hai topic mới, cùng key `bookingId`, dùng lại outbox và `processed_event` trong `common`.

| Topic | Message | Payload chính |
| --- | --- | --- |
| `payment.events` | `PaymentCompleted` | `paymentId`, `bookingId`, `amount`, `method`, `paidAt` |
| | `RefundCompleted` | `refundId`, `paymentId`, `bookingId`, `amount` |
| `payment.commands` | `RefundRequested` | `refundId`, `paymentId`, `bookingId`, `amount`, `reason` |
| `booking.events` (đã có) | `BookingConfirmed`, `BookingAwaitingSupplier` | Như `BookingCreated`, thêm `respondBy` khi chờ supplier |

Không phát `PaymentFailed` như `tech-stack.md` liệt kê: saga không làm gì khi một lần trả thất bại, còn giao diện đọc lỗi qua API.

## Dữ liệu

**`payment-service`**

| Bảng | Cột chính | Ràng buộc |
| --- | --- | --- |
| `payment` | `booking_id`, `client_id`, `amount`, `status`, `refunded_amount` | Unique `booking_id`; `refunded_amount <= amount` |
| `payment_attempt` | `payment_id`, `idempotency_key`, `gateway`, `txn_ref`, `gateway_txn_id`, `status`, `failure_code`, `expires_at`, `next_check_at` | Unique `txn_ref`; unique `(gateway, gateway_txn_id)`; unique `(payment_id, idempotency_key)` |
| `refund` | `id` (do bên yêu cầu sinh), `attempt_id`, `amount`, `reason`, `status`, `tries`, `next_try_at` | Khóa chính `id`, nên lệnh gửi lặp không hoàn hai lần |
| `gateway_message` | Nội dung IPN và phản hồi của VNPay, đã bỏ chữ ký | Chỉ thêm, dùng để tra soát |

- `payment`: `PENDING` → `COMPLETED` → `PARTIALLY_REFUNDED` hoặc `REFUNDED`
- `payment_attempt`: `PENDING` → `SUCCEEDED`, `FAILED`, `EXPIRED`
- `refund`: `PENDING` → `PROCESSING` → `SUCCEEDED` hoặc `MANUAL_REVIEW`

`refunded_amount` chỉ tính phần hoàn của lần trả được ghi nhận. Khoản trả thừa ở tab thứ hai hoàn riêng theo `attempt_id`, không làm booking trông như đã hoàn tiền.

**`booking-service`**

- Bảng `saga_instance`: `booking_id`, `step`, `payment_id`, `refund_id`, `refund_amount`, `deadline_at`. `step` gồm `AWAITING_PAYMENT`, `AWAITING_SUPPLIER`, `REFUNDING`, `DONE`, đổi cùng transaction với `booking.status`.
- Thêm `SUPPLIER` vào `actor` của lịch sử trạng thái và `cancelledBy` trong contract.

## Quy tắc tiền

- **Hoàn 100% gồm phí dịch vụ:** tiền về trễ, trả trùng, supplier từ chối hoặc quá hạn.
- **Khách hủy booking đã xác nhận:** `(total_amount − service_fee) × tỷ lệ`, tỷ lệ theo chính sách đã lưu trong booking và số ngày trước check-in theo giờ Việt Nam. Số tiền phải hiện trước khi khách xác nhận hủy.
- **Hạn của supplier:** 24 giờ, hoặc đến giờ check-in nếu sớm hơn.

## Các job

| Job | Service | Chu kỳ | Việc |
| --- | --- | --- | --- |
| Đối soát | payment | 30 giây | `querydr` các lần trả còn treo: sau 5 phút, tại `expiresAt` + 30 giây, rồi giãn dần đến 24 giờ |
| Hoàn tiền | payment | 10 giây | Gọi VNPay ngoài transaction, lưu kết quả sau |
| Hạn supplier | booking | 1 phút | Hủy và yêu cầu hoàn khi quá `deadline_at` |

## Thay đổi ở phần đang có

- **`api-gateway`:** hiện chặn mọi đường dẫn không khai báo, nên cần route và quyền cho `/api/v1/payments/**` và `/api/v1/supplier/bookings/**`.
- **Giới hạn tần suất:** chính sách `payment` (30 lần/15 phút) đang áp cho cả `/payments/**`. Request không đăng nhập được đếm theo IP, nên **IPN của VNPay sẽ bị chặn sau 30 giao dịch**. Tách riêng: `POST` giữ 30, `GET` của khách vào nhóm `authenticated`, webhook có chính sách riêng đặt trước.
- **Trang checkout:** thay thông báo "Chưa hỗ trợ thanh toán trực tuyến" bằng nút thanh toán; thêm trạng thái "Đang xác nhận thanh toán", lỗi và thử lại. Câu "Bạn chưa bị trừ tiền" khi hết giờ chỉ được hiện nếu không có lần trả nào còn treo.
- **Dev:** VNPay không gọi được vào `localhost`. Thêm cổng giả lập chỉ bật ở profile `dev`, có nút thành công, thất bại, gửi IPN trễ và gửi trùng.

## Đợt 1 đang chạy thế nào

API và event đúng như [payment.yaml](contracts/payment.yaml) và [events.yaml](contracts/events.yaml). Những phần của thiết kế chưa có:

- **Đối soát và trạng thái `EXPIRED`:** IPN mất hẳn thì lần trả nằm ở `PENDING`, phải đợi đợt 2. Cổng giả lập giữ lịch gửi IPN trong bộ nhớ, nên tắt `payment-service` trước khi IPN được gửi cũng là mất IPN.
- **Hoàn tiền không rõ kết quả:** chuyển thẳng `MANUAL_REVIEW` vì chưa có `querydr` để hỏi lại. Khoản đang gửi dở mà service bị tắt cũng chuyển sau 5 phút. Theo dõi bằng metric `payment.refund.manual.review`.
- **Bước `AWAITING_SUPPLIER` và `deadline_at`** của `saga_instance`: thêm ở đợt 3.

Cổng giả lập chỉ có bean khi `travelbook.payment.simulator.enabled=true`, và chỉ profile `dev` bật. Ở môi trường khác, `POST /payments` trả `PAYMENT_METHOD_UNAVAILABLE`.

## Thứ tự làm

| Đợt | Nội dung | Xong khi |
| --- | --- | --- |
| 1 | Cổng giả lập, thanh toán, `PaymentCompleted`, xác nhận ngay; hoàn tiền khi về trễ hoặc trả trùng | Đặt và trả tiền được từ đầu đến cuối; test IPN trùng, IPN trễ và tắt service giữa chừng đều đúng cả phòng lẫn tiền |
| 2 | Kết nối VNPay sandbox, đối soát | Trả tiền thật trên sandbox; tắt IPN vẫn xác nhận được |
| 3 | Supplier xác nhận, từ chối, quá hạn | Cả ba nhánh đúng tồn phòng và tiền |
| 4 | Khách hủy booking đã xác nhận, hoàn theo chính sách | Đúng bảng tỷ lệ ở mục 2.1 của business rules |

Trước khi xong đợt 3, booking của property `MANUAL` chưa có ai xác nhận được, nên `POST /payments` phải từ chối chúng.

**Chưa gồm:** gửi email, payout và sổ cái escrow, lưu thẻ, MoMo, ZaloPay, chuyển khoản (wireframe cho 2 giờ, trái với giữ chỗ 15 phút), dispute và màn hình hoàn tiền của staff. Khoản `MANUAL_REVIEW` tạm xem bằng cảnh báo và database.

## Đã quyết

Cả bốn đề xuất được duyệt ngày 28/12/2026.

| # | Câu hỏi | Quyết định |
| --- | --- | --- |
| 1 | Cổng thanh toán đầu tiên | VNPay: một tích hợp dùng được cho cả thẻ nội địa, thẻ quốc tế và QR. Bạn cần tự đăng ký tài khoản sandbox |
| 2 | Giữ phòng thêm 2 phút sau khi đồng hồ về 0 | Có |
| 3 | `payment-service` gọi `booking-service` bằng token của khách | Có, thay cho token riêng của service |
| 4 | Khách hủy khi đang chờ supplier (business rules chưa nói) | Hoàn 100% gồm phí dịch vụ, vì supplier chưa nhận |

## Nguồn

Tài liệu VNPay: [thanh toán và IPN](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html), [truy vấn và hoàn tiền](https://sandbox.vnpayment.vn/apis/docs/truy-van-hoan-tien/querydr&refund.html), [bảng mã lỗi](https://sandbox.vnpayment.vn/apis/docs/bang-ma-loi/). VNPay gọi lại IPN tối đa 10 lần, cách nhau 5 phút, khi không nhận được `00` hoặc `02`. Tài liệu không nói rõ hoàn tiền là đồng bộ hay cần hỏi lại, nên phải thử trên sandbox ở đợt 2.
