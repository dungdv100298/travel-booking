import { checkoutUrl, expect, fillGuest, login, mock, test } from "./helpers";

test("token không xuống trình duyệt, cookie đúng thuộc tính", async ({ page, context }) => {
  const bodies: string[] = [];
  page.on("response", async (response) => {
    if (response.url().includes(":3101")) bodies.push(await response.text().catch(() => ""));
  });
  await login(page, "client1@travelbook.dev", "/account/bookings");
  await expect(page.getByText("Bạn chưa có chuyến đi nào sắp tới")).toBeVisible();

  const cookies = (await context.cookies()).filter((cookie) => cookie.name.startsWith("tb_"));
  expect(cookies).toHaveLength(1);
  expect(cookies[0]).toMatchObject({ name: "tb_session", httpOnly: true, sameSite: "Lax" });
  expect(await page.evaluate(() => document.cookie)).not.toContain("tb_session");
  // JWT luôn bắt đầu bằng "eyJ".
  expect(bodies.join("\n")).not.toContain("eyJ");
});

test("request ghi dữ liệu thiếu CSRF hoặc khác origin bị chặn", async ({ page, baseURL }) => {
  await login(page, "client1@travelbook.dev");
  const send = (headers: Record<string, string>) =>
    page.request.post("/api/bff/api/v1/bookings/1/cancel", { headers, data: { reason: "x" } });
  const noToken = await send({ origin: baseURL! });
  expect(noToken.status()).toBe(403);
  expect(((await noToken.json()) as { code: string }).code).toBe("CSRF_INVALID");
  expect((await send({ origin: "https://evil.example", "x-csrf-token": "x" })).status()).toBe(403);
  expect((await page.request.post("/api/auth/logout", { headers: { origin: baseURL! } })).status()).toBe(403);
});

test("BFF không chuyển tiếp đường dẫn ngoài API", async ({ page }) => {
  expect((await page.request.get("/api/bff/actuator/env")).status()).toBe(404);
  expect((await page.request.get("/api/bff/api/v1/%2e%2e/%2e%2e/actuator")).status()).toBe(404);
  expect((await page.request.post("/api/internal/revalidate", { data: { tags: ["properties"] } })).status()).toBe(401);
});

test("tự làm mới token, nhiều request song song chỉ làm mới một lần", async ({ page }) => {
  // Token 31 giây: vừa đăng nhập 1-2 giây là vào vùng phải làm mới (30 giây trước hạn).
  await mock({ accessTokenSeconds: 31 });
  await login(page, "client1@travelbook.dev");
  await page.waitForTimeout(2_000);
  await mock({ accessTokenSeconds: 900 });
  const before = (await mock({})).refreshCount;
  const statuses = await page.evaluate(() =>
    Promise.all(Array.from({ length: 6 }, () => fetch("/api/bff/api/v1/bookings").then((response) => response.status))),
  );
  expect(statuses).toEqual(Array(6).fill(200));
  expect((await mock({})).refreshCount - before).toBe(1);
});

test("mở trang khi token hết hạn: server làm mới rồi hiện trang bình thường", async ({ page }) => {
  await mock({ accessTokenSeconds: 31 });
  // Đăng nhập chạy trong route handler, còn trang này làm mới token lúc render.
  await login(page, "client1@travelbook.dev", checkoutUrl);
  await page.waitForTimeout(2_000);
  await mock({ accessTokenSeconds: 900 });
  const before = (await mock({})).refreshCount;
  await page.reload();
  await expect(page.getByRole("button", { name: "Giữ chỗ 15 phút" })).toBeVisible();
  expect((await mock({})).refreshCount - before).toBe(1);
});

test("phiên bị thu hồi khi đang điền form thì hỏi đăng nhập lại", async ({ page, context }) => {
  await login(page, "client1@travelbook.dev", checkoutUrl);
  await fillGuest(page);
  await context.clearCookies({ name: "tb_session" });
  await page.getByRole("button", { name: "Giữ chỗ 15 phút" }).click();
  const dialog = page.getByRole("dialog", { name: "Phiên đăng nhập đã hết" });
  await expect(dialog.getByRole("link", { name: "Đăng nhập lại" })).toHaveAttribute("href", /returnTo=%2Fcheckout/);
});

test("đăng xuất xóa session và quay về trang chủ", async ({ page, context, isMobile }) => {
  await login(page, "client1@travelbook.dev");
  const session = (await context.cookies()).find((cookie) => cookie.name === "tb_session")!;
  if (isMobile) await page.getByText("Menu", { exact: true }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Đăng xuất" }).filter({ visible: true }).click();
  await expect(page.getByRole("link", { name: "Đăng nhập" })).toBeVisible();

  // Dùng lại cookie cũ cũng không vào được.
  await context.addCookies([session]);
  expect((await page.request.get("/api/bff/api/v1/bookings")).status()).toBe(401);
});

test("callback giả không đăng nhập được", async ({ page }) => {
  await page.goto("/api/auth/callback?code=abc&state=xyz");
  await page.waitForURL(/\/login-error\?reason=expired/);
  await expect(page.getByText("Lượt đăng nhập đã quá hạn")).toBeVisible();
});

test("header bảo mật và nonce mới cho mỗi request", async ({ page }) => {
  const nonceOf = async (path: string) => {
    const response = await page.request.get(path);
    const csp = response.headers()["content-security-policy"] ?? "";
    expect(response.headers()["x-content-type-options"]).toBe("nosniff");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
    const html = await response.text();
    const scripts = html.match(/<script\b[^>]*>/g) ?? [];
    expect(scripts.length).toBeGreaterThan(0);
    expect(scripts.filter((tag) => !tag.includes(`nonce="${nonce}"`))).toEqual([]);
    return nonce;
  };
  for (const path of ["/", "/search?city=ha-noi", "/property/the-grand-ha-noi"]) {
    expect(await nonceOf(path)).not.toBe(await nonceOf(path));
  }
});
