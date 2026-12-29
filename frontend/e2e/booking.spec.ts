import { checkIn, checkOut, checkoutUrl, expect, fillGuest, formatDate, login, mock, stayQuery, submitLogin, test } from "./helpers";

test("tìm phòng, đăng nhập, giữ chỗ, xem đếm ngược rồi hủy", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "The Grand Hà Nội" })).toBeVisible();

  // Gõ không dấu, chọn gợi ý bằng bàn phím.
  const destination = page.getByRole("combobox", { name: "Điểm đến" });
  await destination.fill("ha noi");
  await expect(page.getByRole("option", { name: /Hà Nội/ })).toBeVisible();
  await destination.press("ArrowDown");
  await destination.press("Enter");
  await expect(destination).toHaveValue("Hà Nội");
  await page.getByRole("button", { name: "Tìm kiếm" }).click();
  await page.waitForURL(/\/search\?city=ha-noi/);
  await expect(page.getByText("2 chỗ nghỉ", { exact: true }).filter({ visible: true })).toBeVisible();

  await page.goto(`/search?city=ha-noi&${stayQuery}`);
  await expect(page.getByText(/2 đêm: 1,700,000₫/)).toBeVisible();
  await page.getByRole("link", { name: "The Grand Hà Nội" }).click();
  await page.waitForURL(/\/property\/the-grand-ha-noi/);
  await page.getByRole("link", { name: "Chọn phòng Deluxe Room" }).click();

  // Chưa đăng nhập: qua Keycloak rồi quay lại đúng trang checkout.
  await submitLogin(page, "client1@travelbook.dev");
  await page.waitForURL(/\/checkout\?.*roomType=11/);
  await expect(page.getByLabel("Họ và tên")).toHaveValue("Nguyễn Văn An");
  await expect(page.getByText("1,955,000₫")).toBeVisible();

  await page.getByLabel("Số điện thoại").fill("123");
  await page.getByRole("button", { name: "Giữ chỗ 15 phút" }).click();
  await expect(page.getByText("Số điện thoại chưa đúng")).toBeVisible();

  await fillGuest(page);
  await page.getByRole("button", { name: "Giữ chỗ 15 phút" }).click();
  await page.waitForURL(/\/checkout\/\d+$/);
  await expect(page.getByRole("timer")).toHaveText(/^1[45]:\d\d$/);
  await expect(page.getByRole("button", { name: "Thanh toán 1,955,000₫" })).toBeEnabled();
  await expect(page.getByText("Đặt phòng thành công")).toHaveCount(0);

  await page.getByRole("link", { name: "Xem chi tiết đặt phòng" }).click();
  await page.waitForURL(/\/account\/bookings\/\d+$/);
  await expect(page.getByText(`${formatDate(checkIn)}, từ 14:00`)).toBeVisible();
  await expect(page.getByText(`${formatDate(checkOut)}, trước 12:00`)).toBeVisible();

  await page.getByRole("button", { name: "Hủy đặt phòng" }).click();
  await page.getByRole("button", { name: "Xác nhận hủy" }).click();
  await expect(page.getByText("Chọn một lý do.")).toBeVisible();
  await page.getByLabel("Thay đổi kế hoạch").check();
  await page.getByRole("button", { name: "Xác nhận hủy" }).click();
  await expect(page.getByText("Lý do: Thay đổi kế hoạch")).toBeVisible();
  await expect(page.getByRole("button", { name: "Hủy đặt phòng" })).toHaveCount(0);

  await page.goto("/account/bookings?tab=da-huy");
  await expect(page.getByRole("heading", { name: "The Grand Hà Nội" })).toBeVisible();
});

test("thẻ bị từ chối, trả lại thành công thì booking được xác nhận", async ({ page }) => {
  await login(page, "client1@travelbook.dev", checkoutUrl);
  await fillGuest(page);
  await page.getByRole("button", { name: "Giữ chỗ 15 phút" }).click();
  await page.waitForURL(/\/checkout\/\d+$/);

  await page.getByRole("button", { name: /^Thanh toán/ }).click();
  await page.getByRole("button", { name: "Thẻ bị từ chối" }).click();
  await page.waitForURL(/payment=return$/);
  await expect(page.getByText("Đang xác nhận thanh toán")).toBeVisible();
  await expect(page.getByText("Thẻ của bạn bị ngân hàng từ chối")).toBeVisible();

  await page.getByRole("button", { name: /^Thanh toán lại/ }).click();
  await page.getByRole("button", { name: "Trả tiền thành công" }).click();
  await page.waitForURL(/payment=return$/);
  await expect(page.getByText("Đặt phòng thành công")).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toContainText("Xác nhận");

  await page.getByRole("link", { name: "Xem chi tiết đặt phòng" }).click();
  await page.waitForURL(/\/account\/bookings\/\d+$/);
  await expect(page.getByText("Đã xác nhận").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Hủy đặt phòng" })).toHaveCount(0);
});

test("bỏ dở ở cổng thanh toán thì quay về trả lại được", async ({ page }) => {
  await login(page, "client1@travelbook.dev", checkoutUrl);
  await fillGuest(page);
  await page.getByRole("button", { name: "Giữ chỗ 15 phút" }).click();
  await page.waitForURL(/\/checkout\/\d+$/);
  await page.getByRole("button", { name: /^Thanh toán/ }).click();
  await page.getByRole("button", { name: "Quay lại, không trả tiền" }).click();
  await page.getByRole("button", { name: "Tôi chưa trả tiền, thanh toán lại" }).click();
  await expect(page.getByText("Lần thanh toán trước chưa có kết quả")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Thanh toán lại/ })).toBeEnabled();
});

test("hết phòng giữa lúc điền thông tin", async ({ page }) => {
  await login(page, "client1@travelbook.dev", checkoutUrl);
  await fillGuest(page);
  await mock({ sellOut: 11 });
  await page.getByRole("button", { name: "Giữ chỗ 15 phút" }).click();

  await expect(page.getByText("Phòng vừa hết", { exact: true })).toBeVisible();
  await expect(page.getByText(new RegExp(`đêm ${formatDate(checkIn)}`))).toBeVisible();
  // Gợi ý loại phòng khác cùng ngày.
  await page.getByRole("link", { name: /Suite Premier/ }).click();
  await page.waitForURL(/roomType=12/);
  await expect(page.getByRole("button", { name: "Giữ chỗ 15 phút" })).toBeVisible();
});

test("hết thời gian giữ chỗ", async ({ page }) => {
  await login(page, "client1@travelbook.dev", checkoutUrl);
  await mock({ holdSeconds: 6 });
  await fillGuest(page);
  await page.getByRole("button", { name: "Giữ chỗ 15 phút" }).click();
  await page.waitForURL(/\/checkout\/\d+$/);
  await expect(page.getByRole("timer")).toHaveText(/^00:0\d$/);

  const dialog = page.getByRole("dialog", { name: "Thời gian giữ chỗ đã hết" });
  await expect(dialog).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Tìm phòng khác" })).toBeVisible();
  await dialog.getByRole("link", { name: "Thử lại từ đầu" }).click();
  await page.waitForURL(/\/checkout\?.*roomType=11/);
  await expect(page.getByRole("button", { name: "Giữ chỗ 15 phút" })).toBeVisible();
});

test("mất mạng khi gửi rồi gửi lại thì chỉ có một booking", async ({ page }) => {
  await login(page, "client1@travelbook.dev", checkoutUrl);
  await fillGuest(page);

  const keys: (string | undefined)[] = [];
  let dropped = false;
  await page.route("**/api/bff/api/v1/bookings", async (route) => {
    keys.push(route.request().headers()["idempotency-key"]);
    if (dropped) return route.continue();
    dropped = true;
    // Server đã nhận và giữ chỗ, nhưng câu trả lời bị mất.
    await route.fetch();
    await route.abort("connectionreset");
  });

  const submit = page.getByRole("button", { name: "Giữ chỗ 15 phút" });
  await submit.click();
  await expect(page.getByText("Không kết nối được")).toBeVisible();
  await submit.click();
  await page.waitForURL(/\/checkout\/\d+$/);
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);

  await page.goto("/account/bookings");
  await expect(page.getByRole("link", { name: /Xem chi tiết/ })).toHaveCount(1);
});

test("mở hai tab đặt cùng phòng thì tab sau được dẫn tới chỗ đang giữ", async ({ page, context }) => {
  await login(page, "client1@travelbook.dev", checkoutUrl);
  const other = await context.newPage();
  await other.goto(checkoutUrl);
  for (const tab of [page, other]) await fillGuest(tab);

  await page.getByRole("button", { name: "Giữ chỗ 15 phút" }).click();
  await page.waitForURL(/\/checkout\/\d+$/);
  await other.getByRole("button", { name: "Giữ chỗ 15 phút" }).click();
  await expect(other.getByText("Bạn đang giữ phòng này rồi")).toBeVisible();
  await other.getByRole("link", { name: "Mở chỗ đang giữ" }).click();
  await other.waitForURL(page.url());
  await expect(other.getByRole("timer")).toBeVisible();
});

test("phòng hết sẵn thì trang chi tiết gợi ý ngày khác hoặc báo hết", async ({ page }) => {
  await mock({ sellOut: 11 });
  await mock({ sellOut: 12 });
  await page.goto(`/property/the-grand-ha-noi?${stayQuery}`);
  await expect(page.getByText("Hết phòng trong ngày bạn chọn")).toBeVisible();
  await expect(page.getByRole("link", { name: /Chọn phòng/ })).toHaveCount(0);

  await page.goto(`/search?city=ha-noi&${stayQuery}`);
  await expect(page.getByText("Hết phòng", { exact: true })).toBeVisible();
});

test("không xem được booking của người khác", async ({ page, browser }) => {
  await login(page, "client1@travelbook.dev", checkoutUrl);
  await fillGuest(page);
  await page.getByRole("button", { name: "Giữ chỗ 15 phút" }).click();
  await page.waitForURL(/\/checkout\/\d+$/);
  const id = page.url().split("/").at(-1);

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await login(otherPage, "client2@travelbook.dev");
  await otherPage.goto(`/account/bookings/${id}`);
  await expect(otherPage.getByText("Không tìm thấy trang này")).toBeVisible();
  await other.close();
});

test("tìm kiếm: ngày đã qua, lọc và không có kết quả", async ({ page }) => {
  await page.goto("/search?city=ha-noi&checkin=2020-01-01&checkout=2020-01-02");
  await expect(page.getByText("Ngày nhận phòng đã qua").first()).toBeVisible();

  await page.goto("/search?city=ha-noi&type=RESORT");
  await expect(page.getByText("Không tìm thấy chỗ nghỉ phù hợp")).toBeVisible();
  await page.getByRole("link", { name: "Đặt lại bộ lọc" }).last().click();
  await expect(page.getByText("2 chỗ nghỉ", { exact: true }).filter({ visible: true })).toBeVisible();

  // HTML được stream nên mã trạng thái là 200; Next chèn noindex để máy tìm kiếm không lưu trang.
  await page.goto("/property/khong-co");
  await expect(page.getByText("Không tìm thấy trang này")).toBeVisible();
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
});

test("chọn ngày trên lịch hiển thị dd/mm/yyyy", async ({ page }) => {
  await page.goto("/property/the-grand-ha-noi");
  await page.getByRole("button", { name: /Nhận phòng/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Đến tháng tiếp theo" }).click();
  const days = dialog.locator("[role=gridcell] button:not([disabled])");
  await days.nth(9).click();
  await days.nth(11).click();
  await expect(dialog.getByText(/· 2 đêm/)).toBeVisible();
  await dialog.getByRole("button", { name: "Chọn ngày này" }).click();
  await page.getByRole("button", { name: "Kiểm tra phòng trống" }).click();
  await page.waitForURL(/checkin=\d{4}-\d{2}-\d{2}&checkout=/);
  await expect(page.getByRole("link", { name: "Chọn phòng Deluxe Room" })).toBeVisible();
});
