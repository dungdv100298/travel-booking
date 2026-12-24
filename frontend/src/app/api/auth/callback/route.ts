import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/server/env";
import { finishLogin } from "@/server/oidc";
import {
  loginCookieName,
  loginCookieOptions,
  readSessionId,
  sessionCookieName,
  sessionCookieOptions,
  sessionStore,
} from "@/server/session";
import { randomToken, safeEqual } from "@/server/session-store";

function backTo(path: string): NextResponse {
  const response = NextResponse.redirect(new URL(path, env().APP_ORIGIN));
  response.cookies.set(loginCookieName(), "", { ...loginCookieOptions(), maxAge: 0 });
  response.headers.set("cache-control", "no-store");
  return response;
}

export async function GET(request: NextRequest) {
  const state = request.nextUrl.searchParams.get("state");
  const browserState = request.cookies.get(loginCookieName())?.value;
  if (!state || !browserState || !safeEqual(state, browserState)) {
    return backTo("/login-error?reason=expired");
  }

  try {
    const attempt = await sessionStore().takeLogin(state);
    if (!attempt) return backTo("/login-error?reason=expired");

    const tokens = await finishLogin(request.nextUrl.search, { ...attempt, state });

    // Luôn cấp session id mới sau khi đăng nhập, bỏ session cũ nếu có.
    const previousId = await readSessionId();
    if (previousId) await sessionStore().destroy(previousId);
    const sessionId = await sessionStore().create({ ...tokens, csrfToken: randomToken() });

    const response = backTo(attempt.returnTo);
    response.cookies.set(sessionCookieName(), sessionId, sessionCookieOptions());
    return response;
  } catch (error) {
    console.error(JSON.stringify({ level: "error", msg: "login callback", error: String(error) }));
    return backTo("/login-error?reason=failed");
  }
}
