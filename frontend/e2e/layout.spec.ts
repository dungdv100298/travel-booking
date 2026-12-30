import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { checkoutUrl, expect, fillGuest, login, stayQuery, test } from "./helpers";

/** WCAG 2.1 AA, không cuộn ngang, vùng chạm tối thiểu 44x44 (trừ link nằm trong câu chữ). */
async function check(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map((item) => `${name}: ${item.id} ${item.nodes[0]?.html}`)).toEqual([]);

  const layout = await page.evaluate(() => {
    const small = [...document.querySelectorAll<HTMLElement>("a, button, select, input, summary")]
      .filter((element) => {
        // Với ô chọn, vùng chạm là cả nhãn bao quanh, kể cả khi ô thật bị ẩn.
        const target = element.matches("input[type=checkbox], input[type=radio]") ? element.closest("label") : element;
        if (!target || !target.checkVisibility() || target.closest(".sr-only")) return false;
        // Link trong đoạn văn được WCAG miễn; link phủ cả thẻ có ::after lớn hơn chính nó.
        if (element.matches("p a, h2 a, h3 a, [data-prose] a, .sr-only")) return false;
        const { width, height } = target.getBoundingClientRect();
        return width > 0 && (width < 43.5 || height < 43.5);
      })
      .map((element) => element.outerHTML.slice(0, 120));
    return { small, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  expect(layout.overflow, `${name}: cuộn ngang`).toBeLessThanOrEqual(0);
  expect(layout.small, `${name}: vùng chạm nhỏ`).toEqual([]);

  if (process.env.SCREENSHOT_DIR) {
    const size = page.viewportSize()!.width;
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/${name}-${size}.png`, fullPage: true });
  }
}

test("trang công khai", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "The Grand Hà Nội" })).toBeVisible();
  await check(page, "home");

  await page.goto(`/search?city=ha-noi&${stayQuery}`);
  await expect(page.getByText(/2 đêm: 1,700,000₫/)).toBeVisible();
  await check(page, "search");

  await page.goto(`/property/the-grand-ha-noi?${stayQuery}`);
  await expect(page.getByRole("link", { name: "Chọn phòng Deluxe Room" })).toBeVisible();
  await check(page, "property");

  await page.getByRole("button", { name: /Nhận phòng/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await check(page, "date-picker");

  await page.goto("/");
  await page.getByRole("link", { name: "Chính sách khách hàng" }).click();
  await expect(page.getByRole("heading", { name: "KH-5.2 Cách đếm số ngày trước khi nhận phòng" })).toBeVisible();
  await check(page, "policies");
  const pdf = await page.request.get((await page.getByRole("link", { name: "Tải bản PDF" }).getAttribute("href"))!);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
});

test("trang của khách", async ({ page }) => {
  await login(page, "client1@travelbook.dev", checkoutUrl);
  await check(page, "checkout");
  await fillGuest(page);
  await page.getByRole("button", { name: "Giữ chỗ 15 phút" }).click();
  await page.waitForURL(/\/checkout\/\d+$/);
  await expect(page.getByRole("timer")).toHaveText(/^1\d:\d\d$/);
  await check(page, "hold");
  await page.goto("/account/bookings");
  await expect(page.getByRole("link", { name: /Xem chi tiết/ })).toBeVisible();
  await check(page, "bookings");
  await page.getByRole("link", { name: /Xem chi tiết/ }).click();
  await page.getByRole("button", { name: "Hủy đặt phòng" }).click();
  await check(page, "cancel");
});

test("trang của supplier và staff", async ({ page, context }) => {
  await login(page, "supplier1@travelbook.dev", "/supplier/properties");
  await expect(page.getByRole("heading", { name: "The Grand Hà Nội" })).toBeVisible();
  await check(page, "supplier-list");
  await page.goto("/supplier/properties/1");
  await expect(page.getByLabel("Tên chỗ nghỉ")).toBeVisible();
  await expect(page.getByLabel("Wifi miễn phí")).toBeChecked();
  await check(page, "supplier-edit");
  await page.goto("/supplier/properties/1/rooms");
  await expect(page.getByRole("heading", { name: "Deluxe Room" })).toBeVisible();
  await check(page, "supplier-rooms");
  await page.goto("/supplier/properties/1/calendar");
  await expect(page.getByRole("heading", { name: /^Tháng/ })).toBeVisible();
  await check(page, "supplier-calendar");
  await page.getByRole("link", { name: "Chính sách nhà cung cấp" }).click();
  await expect(page.getByRole("heading", { name: "NCC-9.3 Công thức và ví dụ số tiền thực nhận" })).toBeVisible();
  await check(page, "supplier-policies");

  await context.clearCookies();
  await login(page, "staff1@travelbook.dev", "/admin/listings");
  await expect(page.getByRole("heading", { name: "Villa Sunset Mũi Né" })).toBeVisible();
  await check(page, "admin-list");
  await page.getByRole("link", { name: "Xem và duyệt Villa Sunset Mũi Né" }).click();
  await expect(page.getByRole("button", { name: "Duyệt chỗ nghỉ" })).toBeVisible();
  await check(page, "admin-detail");
});
