import { expect, test as base, type Page } from "@playwright/test";
import { addDays, formatDate, todayInVietnam } from "../src/lib/dates";

const MOCK = "http://localhost:8190";
export const PASSWORD = "Dev@12345";

export const today = todayInVietnam();
export const checkIn = addDays(today, 10);
export const checkOut = addDays(today, 12);
export const stayQuery = `checkin=${checkIn}&checkout=${checkOut}&adults=2`;
export { addDays, formatDate };

export async function mock(body: Record<string, unknown>): Promise<{ refreshCount: number }> {
  const response = await fetch(`${MOCK}/__mock`, { method: "POST", body: JSON.stringify(body) });
  return (await response.json()) as { refreshCount: number };
}

/** Xóa phần khung đã cache trong Next, vì mỗi test bắt đầu với dữ liệu mới. */
async function clearCache(baseURL: string) {
  const response = await fetch(`${baseURL}/api/internal/revalidate`, {
    method: "POST",
    headers: { authorization: "Bearer e2e-revalidate-secret" },
    body: JSON.stringify({ tags: ["properties", "cities", "property:1", "property:2", "property:3"] }),
  });
  expect(response.status).toBe(204);
}

/** Mỗi test có backend giả sạch, và thất bại nếu trang có lỗi JavaScript hoặc vi phạm CSP. */
export const test = base.extend<{ cleanState: void }>({
  cleanState: [
    async ({ page, baseURL }, use) => {
      await mock({ reset: true });
      await clearCache(baseURL!);
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
      page.on("console", (message) => {
        if (/content security policy|hydrat/i.test(message.text())) problems.push(message.text());
      });
      await use();
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export async function submitLogin(page: Page, email: string) {
  await page.locator("#username").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.locator("#kc-login").click();
}

export async function login(page: Page, email: string, returnTo = "/") {
  await page.goto(`/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await submitLogin(page, email);
  await page.waitForURL((url) => !url.pathname.startsWith("/realms") && !url.pathname.startsWith("/api/auth"));
}

export async function fillGuest(page: Page) {
  await page.getByLabel("Họ và tên").fill("Nguyễn Văn An");
  await page.getByLabel("Email").fill("an@example.com");
  await page.getByLabel("Số điện thoại").fill("0912 345 678");
}

export const checkoutUrl = `/checkout?property=the-grand-ha-noi&roomType=11&${stayQuery}`;
