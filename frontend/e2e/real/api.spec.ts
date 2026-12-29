// Chạy với API và Keycloak thật: E2E_TARGET=real pnpm test:e2e. Mỗi test tự hủy booking nó tạo.
import { createHash, createHmac } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { Redis } from "ioredis";
import { addDays, formatDate, todayInVietnam } from "../../src/lib/dates";

const PASSWORD = "Dev@12345";
const TOTP_SECRET = "KRZGC5TFNRBG633LIRSXMVDPORYDAMBR";
const SESSION_REDIS = process.env.SESSION_REDIS_URL ?? "redis://localhost:6381/0";

// Ngày ngẫu nhiên trong 1-6 tháng tới để các lần chạy không tranh phòng của nhau.
const checkIn = addDays(todayInVietnam(), 30 + Math.floor(Math.random() * 150));
const checkOut = addDays(checkIn, 2);
const stay = `checkin=${checkIn}&checkout=${checkOut}&adults=2`;

function totp(): string {
  let bits = "";
  for (const char of TOTP_SECRET) bits += "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(char).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest[19]! & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

async function submitLogin(page: Page, user: string) {
  await page.locator("#username").fill(`${user}@travelbook.dev`);
  await page.locator("#password").fill(PASSWORD);
  await page.locator("#kc-login").click();
}

async function login(page: Page, user: string, returnTo = "/") {
  await page.goto(`/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await submitLogin(page, user);
  if (/^(staff|support|admin)/.test(user)) {
    const otp = page.locator("#otp");
    await otp.fill(totp());
    await page.locator("#kc-login").click();
    // Keycloak chỉ nhận mỗi mã một lần; nếu mã vừa được dùng thì đợi mã kế tiếp.
    await page.waitForLoadState();
    if (await otp.isVisible()) {
      await page.waitForTimeout(30_500 - (Date.now() % 30_000));
      await otp.fill(totp());
      await page.locator("#kc-login").click();
    }
  }
  await page.waitForURL((url) => !url.pathname.startsWith("/realms") && !url.pathname.startsWith("/api/auth"));
}

async function newPage(browser: Browser, baseURL: string | undefined): Promise<Page> {
  return (await browser.newContext({ baseURL })).newPage();
}

async function hold(page: Page) {
  await page.getByLabel("Số điện thoại").fill("0912 345 678");
  await page.getByRole("button", { name: "Giữ chỗ 15 phút" }).click();
  await page.waitForURL(/\/checkout\/\d+$/);
}

async function cancel(page: Page) {
  await page.getByRole("button", { name: /^Hủy (giữ chỗ|đặt phòng)$/ }).click();
  await page.getByLabel("Thay đổi kế hoạch").check();
  await page.getByRole("button", { name: "Xác nhận hủy" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("đăng nhập, tìm phòng, giữ chỗ, đếm ngược, làm mới token, hủy, đăng xuất", async ({ page, context, isMobile }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (/content security policy|hydrat/i.test(message.text())) problems.push(message.text());
  });

  await page.goto("/");
  const destination = page.getByRole("combobox", { name: "Điểm đến" });
  await destination.fill("ha noi");
  await page.getByRole("option", { name: /Hà Nội/ }).click();
  await page.getByRole("button", { name: "Tìm kiếm" }).click();
  await page.waitForURL(/\/search\?city=ha-noi/);
  await expect(page.getByRole("link", { name: "The Grand Hà Nội" })).toBeVisible();

  await page.goto(`/property/the-grand-ha-noi?${stay}`);
  await page.getByRole("link", { name: /Chọn phòng/ }).first().click();
  await submitLogin(page, "client1");
  await page.waitForURL(/\/checkout\?/);
  const total = await page.getByRole("region", { name: "Tóm tắt đặt phòng" }).getByText(/₫$/).last().textContent();

  await hold(page);
  await expect(page.getByRole("timer")).toHaveText(/^1[45]:\d\d$/);
  await expect(page.getByRole("region", { name: "Tóm tắt đặt phòng" }).getByText(total!)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Thanh toán/ })).toBeEnabled();

  // Ép access token hết hạn: request kế tiếp phải làm mới với Keycloak thật.
  const sessionId = (await context.cookies()).find((cookie) => cookie.name === "tb_session")!.value;
  const redis = new Redis(SESSION_REDIS);
  const hash = createHash("sha256").update(sessionId);
  const keys = await redis.keys(`*${hash.copy().digest("hex")}*`);
  const key = keys[0] ?? (await redis.keys(`*${hash.digest("base64url")}*`))[0]!;
  const before = JSON.parse((await redis.get(key))!) as { accessToken: string; accessTokenExpiresAt: number };
  await redis.set(key, JSON.stringify({ ...before, accessTokenExpiresAt: 0 }), "KEEPTTL");
  await page.getByRole("link", { name: "Xem chi tiết đặt phòng" }).click();
  await page.waitForURL(/\/account\/bookings\/\d+$/);
  await expect(page.getByText(`${formatDate(checkIn)}, từ`)).toBeVisible();
  const after = JSON.parse((await redis.get(key))!) as typeof before;
  expect(after.accessToken).not.toBe(before.accessToken);
  await redis.quit();

  await cancel(page);
  await expect(page.getByText("Lý do: Thay đổi kế hoạch")).toBeVisible();

  if (isMobile) await page.getByText("Menu", { exact: true }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Đăng xuất" }).filter({ visible: true }).click();
  await expect(page.getByRole("link", { name: "Đăng nhập" })).toBeVisible();
  // Đã thoát cả ở Keycloak: đăng nhập lại phải hỏi mật khẩu.
  await page.goto("/api/auth/login");
  await expect(page.locator("#password")).toBeVisible();
  expect(problems).toEqual([]);
});

test("hai khách tranh phòng cuối: người sau thấy hết phòng, phòng nhả ra thì đặt được", async ({ page, browser, baseURL }) => {
  await login(page, "client2");
  await page.goto("/search?city=ha-noi");
  await page.getByRole("link", { name: /Homestay/ }).first().click();
  await page.waitForURL(/\/property\//);
  await page.goto(`${new URL(page.url()).pathname}?${stay}`);
  // Loại phòng này chỉ có một phòng mỗi đêm.
  await page.getByRole("link", { name: "Chọn phòng Căn gác mái" }).click();
  await page.waitForURL(/\/checkout\?/);
  const checkout = page.url();
  await page.getByLabel("Số điện thoại").fill("0987 654 321");

  const first = await newPage(browser, baseURL);
  await login(first, "client1", `${new URL(checkout).pathname}${new URL(checkout).search}`);
  await hold(first);

  await page.getByRole("button", { name: "Giữ chỗ 15 phút" }).click();
  await expect(page.getByText("Phòng vừa hết", { exact: true })).toBeVisible();

  await cancel(first);
  await first.context().close();
  // Phòng đã nhả: gửi lại (cùng Idempotency-Key trong tab này) phải giữ được.
  await page.goto(checkout);
  await hold(page);
  await cancel(page);
});

test("supplier tạo chỗ nghỉ, staff duyệt (TOTP), khách thấy; đổi tên thì phải duyệt lại", async ({ page, browser, baseURL }) => {
  const name = `Nhà Thử E2E ${Date.now().toString().slice(-6)}`;
  await login(page, "supplier1", "/supplier/properties/new");
  await page.getByLabel("Loại hình").selectOption("HOMESTAY");
  await page.getByLabel("Tên chỗ nghỉ").fill(name);
  await page.getByLabel("Mô tả ngắn").fill("Chỗ nghỉ do test tự động tạo");
  await page.getByLabel("Mô tả đầy đủ").fill("Chỗ nghỉ do test tự động tạo để kiểm tra luồng duyệt. ".repeat(3));
  await page.getByLabel("Số nhà, tên đường").fill("7 Hoa Hồng");
  await page.getByLabel("Quận, huyện").fill("Phường 4");
  await page.getByLabel("Tỉnh, thành phố").fill("Cần Thơ");
  await page.getByLabel("Vĩ độ").fill("10.03");
  await page.getByLabel("Kinh độ").fill("105.78");
  for (let index = 0; index < 5; index++) {
    await page.getByRole("button", { name: "Thêm ảnh" }).click();
    await page.getByLabel(index === 0 ? "Đường dẫn ảnh bìa" : `Đường dẫn ảnh ${index + 1}`).fill(`https://picsum.photos/seed/e2e-${index}/1200/800`);
  }
  await page.getByRole("button", { name: "Lưu và thêm loại phòng" }).click();
  await page.waitForURL(/\/supplier\/properties\/\d+\/rooms$/);
  const roomsUrl = page.url();

  await page.getByRole("button", { name: "Thêm loại phòng" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tên loại phòng").fill("Phòng nhìn vườn");
  await dialog.getByLabel("Loại giường").fill("1 giường đôi");
  await dialog.getByLabel("Giá gốc mỗi đêm").fill("400,000");
  await dialog.getByLabel("Số phòng thực tế").fill("2");
  await dialog.getByRole("button", { name: "Lưu loại phòng" }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("link", { name: "Lịch giá của Phòng nhìn vườn" }).click();
  await page.getByRole("button", { name: "Tháng sau" }).click();
  const day = page.getByRole("button", { name: /15\/\d\d\/\d{4}:/ });
  await day.click();
  await page.getByLabel("Giá mỗi đêm").fill("550000");
  await page.getByRole("button", { name: "Áp dụng", exact: true }).click();
  await expect(day).toHaveAccessibleName(/550,000₫, còn 2\/2 phòng/);
  await page.getByLabel("Trạng thái").selectOption("block");
  await page.getByLabel("Lý do chặn").fill("Bảo trì");
  await page.getByRole("button", { name: "Áp dụng", exact: true }).click();
  await expect(day).toHaveAccessibleName(/đã chặn \(Bảo trì\)/);

  await page.goto(roomsUrl);
  await page.getByRole("button", { name: "Gửi duyệt" }).click();
  await expect(page.getByText("Chỗ nghỉ đang chờ nhân viên TravelBook duyệt.")).toBeVisible();

  const staff = await newPage(browser, baseURL);
  await login(staff, "staff1", "/admin/listings");
  await staff.getByRole("link", { name: `Xem và duyệt ${name}` }).click();
  await staff.getByRole("button", { name: "Duyệt chỗ nghỉ" }).click();
  await expect(staff.getByText("Đã duyệt. Chỗ nghỉ được hiển thị trên trang tìm kiếm.")).toBeVisible();

  const guest = await newPage(browser, baseURL);
  const link = guest.getByRole("link", { name });
  await expect(async () => {
    await guest.goto("/search?city=can-tho");
    await expect(link).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await link.click();
  await expect(guest.getByRole("heading", { level: 1, name })).toBeVisible();
  const publicUrl = guest.url();

  // Đổi tên đưa chỗ nghỉ về hàng đợi, backend báo Next xóa cache nên trang công khai phải mất ngay.
  await page.goto(roomsUrl.replace(/\/rooms$/, ""));
  await page.getByLabel("Tên chỗ nghỉ").fill(`${name} (đổi tên)`);
  await page.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(page.getByText("Đã lưu thay đổi.")).toBeVisible();
  await expect(async () => {
    await guest.goto(publicUrl);
    await expect(guest.getByText("Không tìm thấy trang này")).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });

  await staff.goto("/admin/listings");
  await staff.getByRole("link", { name: `Xem và duyệt ${name}` }).click();
  await staff.getByRole("button", { name: "Từ chối" }).click();
  await staff.getByLabel("Lý do từ chối").fill("Chỗ nghỉ do test tạo, không công khai.");
  await staff.getByRole("button", { name: "Xác nhận từ chối" }).click();
  await expect(staff.getByRole("button", { name: "Duyệt chỗ nghỉ" })).toHaveCount(0);
});

test("support1 và khách không vào được trang duyệt", async ({ page, browser, baseURL }) => {
  await login(page, "support1", "/admin/listings");
  await expect(page.getByText("Tài khoản của bạn không có quyền vào")).toBeVisible();
  const client = await newPage(browser, baseURL);
  await login(client, "client1", "/supplier/properties");
  await expect(client.getByText("Tài khoản của bạn không có quyền vào")).toBeVisible();
});
