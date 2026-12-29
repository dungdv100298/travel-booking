import { defineConfig, devices } from "@playwright/test";

// Mặc định chạy với backend giả. E2E_TARGET=real chạy với API thật đang mở ở APP_URL.
const real = process.env.E2E_TARGET === "real";
const MOCK = "http://localhost:8190";
const APP_PORT = 3101;
const baseURL = real ? (process.env.APP_URL ?? "http://localhost:3100") : `http://localhost:${APP_PORT}`;

const desktop = { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } };
const mobile = { ...devices["Desktop Chrome"], viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true };

export default defineConfig({
  testDir: real ? "./e2e/real" : "./e2e",
  testIgnore: real ? [] : ["**/real/**"],
  // Backend giả giữ một trạng thái chung nên các test phải chạy lần lượt.
  workers: 1,
  timeout: real ? 120_000 : 30_000,
  expect: { timeout: real ? 15_000 : 7_000 },
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    locale: "en-US",
    // Cố ý khác giờ Việt Nam, để lộ lỗi dùng nhầm múi giờ của máy khách.
    timezoneId: "America/Los_Angeles",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: desktop },
    { name: "mobile", use: mobile },
  ],
  webServer: real
    ? undefined
    : [
        { command: "node mocks/server.ts", url: `${MOCK}/__mock`, env: { MOCK_PORT: "8190", APP_ORIGIN: baseURL } },
        {
          command: "node scripts/start.mjs",
          url: `${baseURL}/api/health`,
          env: {
            PORT: String(APP_PORT),
            APP_ORIGIN: baseURL,
            GATEWAY_URL: MOCK,
            KEYCLOAK_ISSUER: `${MOCK}/realms/travelbook`,
            KEYCLOAK_INTERNAL_ORIGIN: "",
            KEYCLOAK_CLIENT_ID: "travelbook-web",
            KEYCLOAK_CLIENT_SECRET: "mock-client-secret",
            // DB 1 để không lẫn với session dev ở DB 0.
            SESSION_REDIS_URL: process.env.E2E_REDIS_URL ?? "redis://localhost:6381/1",
            REVALIDATE_SECRET: "e2e-revalidate-secret",
          },
        },
      ],
});
