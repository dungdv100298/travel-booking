import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { Providers } from "@/components/session/providers";
import { createHandlers } from "../../mocks/handlers";
import { MockDb, type Actor } from "../../mocks/db";

export const CSRF = "csrf-cho-test";

export const client: Actor = {
  id: "client-1", name: "Khách",
  permissions: ["booking:create"],
};
export const supplier: Actor = {
  id: "supplier-1", name: "Nhà cung cấp",
  permissions: ["property:write", "inventory:write"],
};

/** Backend giả ở tầng mạng (MSW) với dữ liệu mới cho mỗi test. */
export function mockApi(actor: Actor) {
  const state = { db: new MockDb() };
  const server = setupServer(
    ...createHandlers(
      () => state.db,
      // Thao tác ghi thiếu CSRF bị coi như chưa đăng nhập, để test lộ ra ngay.
      (request) => (request.method === "GET" || request.headers.get("x-csrf-token") === CSRF ? actor : null),
    ),
  );
  beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
  beforeEach(() => {
    state.db = new MockDb();
    sessionStorage.clear();
  });
  afterEach(() => {
    server.resetHandlers();
    vi.useRealTimers();
  });
  afterAll(() => server.close());
  return { server, state };
}

export function renderApp(ui: ReactNode, permissions: string[] = []) {
  return render(
    <Providers session={{ user: { id: "u1", name: "Người Dùng", email: null, permissions }, csrfToken: CSRF }}>
      {ui}
    </Providers>,
  );
}
