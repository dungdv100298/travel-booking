import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { isSecureOrigin } from "./env";
import { refreshTokens } from "./oidc";
import { sessionRedis } from "./redis";
import { LOGIN_TTL_SECONDS, SessionStore, type SessionData } from "./session-store";
import { ensureFreshSession } from "./token-refresh";

let store: SessionStore | undefined;

export function sessionStore(): SessionStore {
  store ??= new SessionStore(sessionRedis());
  return store;
}

/** `__Host-` buộc cookie phải Secure, Path=/ và không có Domain. */
export function sessionCookieName(): string {
  return isSecureOrigin() ? "__Host-tb_session" : "tb_session";
}

export function loginCookieName(): string {
  return isSecureOrigin() ? "__Host-tb_login" : "tb_login";
}

/** Không đặt maxAge: hạn 30 phút nằm ở Redis, cookie mất khi đóng trình duyệt. */
export function sessionCookieOptions() {
  return { httpOnly: true, sameSite: "lax", secure: isSecureOrigin(), path: "/" } as const;
}

export function loginCookieOptions() {
  return { ...sessionCookieOptions(), maxAge: LOGIN_TTL_SECONDS } as const;
}

export async function readSessionId(): Promise<string | null> {
  return (await cookies()).get(sessionCookieName())?.value ?? null;
}

/** Mỗi request chỉ đọc session một lần, dù nhiều component cùng cần. */
export const getSession = cache(async (): Promise<SessionData | null> => {
  await connection();
  const id = await readSessionId();
  return id ? ensureFreshSession(sessionStore(), id, refreshTokens) : null;
});

/** Dùng ở nơi công khai: Redis hoặc Keycloak lỗi thì coi như khách, trang vẫn mở được. */
export async function getSessionOrGuest(): Promise<SessionData | null> {
  // Ngoài khối try, để lúc build Next dừng ở đây thay vì bị coi là lỗi đọc session.
  await connection();
  try {
    return await getSession();
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        msg: "không đọc được session",
        error: error instanceof Error ? error.message : "unknown",
      }),
    );
    return null;
  }
}
