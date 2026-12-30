# TravelBook frontend

Next.js 16 (App Router) cho ba cổng: khách (`/`), supplier (`/supplier`), nhân viên (`/admin`).
Server của Next.js cũng là lớp BFF: đăng nhập với Keycloak, giữ token và gọi API gateway thay trình duyệt.

## Chạy trên máy

Cần Node 26 (`nvm use`), pnpm 9.7.1, và backend đang chạy (xem `infra/`).

```bash
pnpm install
cp .env.example .env.local   # điền KEYCLOAK_CLIENT_SECRET và REVALIDATE_SECRET
pnpm dev                     # http://localhost:3100
```

Tài khoản dev nằm trong `backend/README.md`. Trang đăng nhập là của Keycloak.

## Chạy không cần backend

```bash
pnpm mock   # gateway và Keycloak giả ở http://localhost:8190, vẫn cần Redis
```

Trong `.env.local`, đặt `GATEWAY_URL=http://localhost:8190`,
`KEYCLOAK_ISSUER=http://localhost:8190/realms/travelbook` và `KEYCLOAK_CLIENT_SECRET=mock-client-secret`.
Đăng nhập bằng `client1@travelbook.dev`, `supplier1@travelbook.dev` hoặc `staff1@travelbook.dev`,
mật khẩu `Dev@12345`.

## Lệnh

| Lệnh | Việc |
| --- | --- |
| `pnpm lint`, `pnpm typecheck`, `pnpm test` | Kiểm tra tĩnh, test component và BFF |
| `pnpm build && pnpm start` | Bản production, chạy giống trong Docker |
| `pnpm test:e2e` | Playwright với backend giả; cần `pnpm build` trước và Redis ở 6381 (đổi bằng `E2E_REDIS_URL`) |
| `E2E_TARGET=real pnpm test:e2e` | Playwright với hệ thống thật đang mở ở cổng 3100 |
| `pnpm gen:policies` | Tạo lại PDF chính sách khi sửa `content/policies`, xem `docs/policies.md` |
| `pnpm gen:api` | Sinh lại type khi `docs/contracts/` đổi. `pnpm gen:api:check` báo lỗi nếu type đã cũ |

## Docker

```bash
docker build -t travelbook-frontend .
```

Container nghe cổng 3000, healthcheck ở `/api/health`. Mọi cấu hình đọc từ biến môi trường lúc chạy
(danh sách trong `.env.example`), trừ `IMAGE_HOSTS` là build arg. Trong Docker, đặt
`KEYCLOAK_INTERNAL_ORIGIN` là địa chỉ nội bộ của Keycloak; `KEYCLOAK_ISSUER` luôn là địa chỉ trình duyệt dùng.

## Cấu trúc

| Thư mục | Nội dung |
| --- | --- |
| `src/app` | Trang và route handler (`api/auth`, `api/bff`, `api/internal/revalidate`) |
| `src/server` | Chỉ chạy ở server: session, OIDC, CSRF, gọi gateway, dữ liệu có cache |
| `src/components` | Giao diện, chia theo nghiệp vụ |
| `src/lib` | Ngày, tiền, quyền, client và type của API |
| `content/policies` | Chính sách khách hàng và nhà cung cấp, nguồn của trang web và PDF |
| `mocks` | Backend giả theo contract, dùng chung cho test component và Playwright |

## Điều cần biết khi sửa

- **Token không xuống trình duyệt.** Session nằm trong Redis, trình duyệt chỉ có cookie `HttpOnly`.
  Component client gọi API bằng `useApi()`, đi qua `/api/bff`. Request ghi dữ liệu phải có CSRF token.
- **HTML render theo từng request** vì CSP dùng nonce. Dữ liệu công khai được cache riêng bằng
  `"use cache"` trong `src/server/catalog.ts`. Trang nào đọc giờ hiện tại phải gọi `await connection()` trước.
- **Next giữ lại state của trang cũ** khi chuyển trang (`cacheComponents`). Form phải tự xóa kết quả gửi
  khi rời trang, xem `checkout-form.tsx`.
- **Cache nằm trong bộ nhớ của từng instance.** Chạy nhiều instance thì cần cache handler dùng Redis,
  nếu không lệnh xóa cache chỉ tới một instance.
- **Đặt sau load balancer** có thêm IP khách vào cuối `X-Forwarded-For`; BFF lấy phần tử cuối.
- **TypeScript 5.9 và ESLint 9:** `typescript-eslint` và `eslint-config-next` chưa hỗ trợ TypeScript 7 và ESLint 10.
