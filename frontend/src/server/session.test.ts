import { describe, expect, it, vi } from "vitest";
import { MemoryRedis } from "@/test/memory-redis";
import { isCsrfValid } from "./csrf";
import { SESSION_IDLE_SECONDS, SessionStore, type SessionData } from "./session-store";
import { RefreshRejectedError, ensureFreshSession, type RefreshedTokens } from "./token-refresh";

const START = Date.UTC(2027, 0, 1);

function setup(expiresInSeconds: number) {
  let time = START;
  const now = () => time;
  const redis = new MemoryRedis(now);
  const store = new SessionStore(redis);
  const session: SessionData = {
    user: { id: "u1", name: "An", email: "an@example.com", permissions: ["booking:create"] },
    csrfToken: "csrf",
    accessToken: "old",
    accessTokenExpiresAt: START / 1000 + expiresInSeconds,
    refreshToken: "refresh-1",
    idToken: "id",
  };
  const refreshed: RefreshedTokens = {
    user: session.user,
    accessToken: "new",
    accessTokenExpiresAt: START / 1000 + 900,
    refreshToken: "refresh-2",
    idToken: "id",
  };
  return { redis, store, session, refreshed, now, advance: (ms: number) => (time += ms) };
}

describe("session", () => {
  it("không lưu session id gốc trong Redis", async () => {
    const { store, redis, session } = setup(900);
    const id = await store.create(session);
    expect(redis.keys().join()).not.toContain(id);
    expect(await store.touch(id)).toEqual(session);
  });

  it("hết hạn sau 30 phút không hoạt động, và được gia hạn khi có hoạt động", async () => {
    const { store, session, advance } = setup(900);
    const id = await store.create(session);
    advance((SESSION_IDLE_SECONDS - 1) * 1000);
    expect(await store.touch(id)).not.toBeNull();
    advance((SESSION_IDLE_SECONDS - 1) * 1000);
    expect(await store.touch(id)).not.toBeNull();
    advance(SESSION_IDLE_SECONDS * 1000);
    expect(await store.touch(id)).toBeNull();
  });

  it("lượt đăng nhập chỉ dùng được một lần", async () => {
    const { store } = setup(900);
    await store.saveLogin("state", { codeVerifier: "v", nonce: "n", returnTo: "/" });
    expect(await store.takeLogin("state")).not.toBeNull();
    expect(await store.takeLogin("state")).toBeNull();
  });
});

describe("làm mới token", () => {
  it("giữ nguyên khi token còn hạn", async () => {
    const { store, session, now } = setup(900);
    const id = await store.create(session);
    const refresh = vi.fn();
    expect((await ensureFreshSession(store, id, refresh, { now }))?.accessToken).toBe("old");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("nhiều request cùng lúc chỉ làm mới một lần", async () => {
    const { store, session, refreshed, now, advance } = setup(10);
    const id = await store.create(session);
    const refresh = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return refreshed;
    });
    const wait = async (ms: number) => {
      advance(ms);
      await new Promise((resolve) => setTimeout(resolve, 5));
    };
    const results = await Promise.all(
      Array.from({ length: 8 }, () => ensureFreshSession(store, id, refresh, { now, wait })),
    );
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(results.map((result) => result?.accessToken)).toEqual(Array(8).fill("new"));
    expect((await store.touch(id))?.refreshToken).toBe("refresh-2");
  });

  it("Keycloak từ chối thì xóa session", async () => {
    const { store, session, now } = setup(10);
    const id = await store.create(session);
    const refresh = async () => {
      throw new RefreshRejectedError();
    };
    expect(await ensureFreshSession(store, id, refresh, { now })).toBeNull();
    expect(await store.touch(id)).toBeNull();
  });

  it("lỗi mạng không làm mất session và nhả khóa", async () => {
    const { store, session, refreshed, now } = setup(10);
    const id = await store.create(session);
    await expect(
      ensureFreshSession(store, id, async () => Promise.reject(new Error("ECONNREFUSED")), { now }),
    ).rejects.toThrow("ECONNREFUSED");
    expect((await ensureFreshSession(store, id, async () => refreshed, { now }))?.accessToken).toBe("new");
  });

  it("không hồi sinh session bị đăng xuất trong lúc làm mới", async () => {
    const { store, session, refreshed, now } = setup(10);
    const id = await store.create(session);
    const refresh = async () => {
      await store.destroy(id);
      return refreshed;
    };
    expect(await ensureFreshSession(store, id, refresh, { now })).toBeNull();
    expect(await store.touch(id)).toBeNull();
  });
});

describe("CSRF", () => {
  const origin = "http://localhost:3100";
  const headers = (entries: Record<string, string>) => new Headers(entries);

  it("cần đúng cả Origin và token", () => {
    expect(isCsrfValid(headers({ origin, "x-csrf-token": "abc" }), origin, "abc")).toBe(true);
    expect(isCsrfValid(headers({ origin, "x-csrf-token": "sai" }), origin, "abc")).toBe(false);
    expect(isCsrfValid(headers({ origin }), origin, "abc")).toBe(false);
    expect(isCsrfValid(headers({ "x-csrf-token": "abc" }), origin, "abc")).toBe(false);
    expect(isCsrfValid(headers({ origin: "https://evil.example", "x-csrf-token": "abc" }), origin, "abc")).toBe(false);
  });
});
