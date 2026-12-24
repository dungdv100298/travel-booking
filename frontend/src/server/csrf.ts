import { safeEqual } from "./session-store";

export const CSRF_HEADER = "x-csrf-token";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isSafeMethod(method: string): boolean {
  return SAFE_METHODS.has(method.toUpperCase());
}

/** Kiểm tra cả Origin lẫn token gắn với session. */
export function isCsrfValid(headers: Headers, appOrigin: string, sessionToken: string): boolean {
  const origin = headers.get("origin");
  if (origin !== new URL(appOrigin).origin) return false;
  const token = headers.get(CSRF_HEADER);
  return token !== null && safeEqual(token, sessionToken);
}
