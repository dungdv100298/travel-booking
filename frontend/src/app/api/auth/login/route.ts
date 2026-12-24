import { NextResponse, type NextRequest } from "next/server";
import { safeReturnTo } from "@/lib/return-to";
import { env } from "@/server/env";
import { startLogin } from "@/server/oidc";
import { loginCookieName, loginCookieOptions, sessionStore } from "@/server/session";

export async function GET(request: NextRequest) {
  const returnTo = safeReturnTo(request.nextUrl.searchParams.get("returnTo"));
  try {
    const { url, state, nonce, codeVerifier } = await startLogin();
    await sessionStore().saveLogin(state, { codeVerifier, nonce, returnTo });

    const response = NextResponse.redirect(url);
    // Gắn lượt đăng nhập với đúng trình duyệt này để chống login CSRF.
    response.cookies.set(loginCookieName(), state, loginCookieOptions());
    response.headers.set("cache-control", "no-store");
    return response;
  } catch (error) {
    console.error(JSON.stringify({ level: "error", msg: "login start", error: String(error) }));
    return NextResponse.redirect(new URL("/login-error?reason=unavailable", env().APP_ORIGIN));
  }
}
