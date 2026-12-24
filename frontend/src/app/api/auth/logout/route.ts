import { NextResponse, type NextRequest } from "next/server";
import { isCsrfValid } from "@/server/csrf";
import { env } from "@/server/env";
import { endSessionUrl } from "@/server/oidc";
import { problem } from "@/server/problem";
import { readSessionId, sessionCookieName, sessionCookieOptions, sessionStore } from "@/server/session";

/** Xóa session của BFF rồi trả URL đăng xuất Keycloak để trình duyệt chuyển tới. */
export async function POST(request: NextRequest) {
  const id = await readSessionId();
  // Không cần token còn hạn để đăng xuất, nên đọc thẳng session.
  const session = id ? await sessionStore().touch(id) : null;
  if (session && !isCsrfValid(request.headers, env().APP_ORIGIN, session.csrfToken)) {
    return problem(403, "CSRF_INVALID", "Yêu cầu không hợp lệ. Hãy tải lại trang rồi thử lại.");
  }

  let redirectTo = "/";
  if (id && session) {
    await sessionStore().destroy(id);
    redirectTo = await endSessionUrl(session.idToken).catch(() => "/");
  }

  const response = NextResponse.json({ redirectTo }, { headers: { "cache-control": "no-store" } });
  response.cookies.set(sessionCookieName(), "", { ...sessionCookieOptions(), maxAge: 0 });
  return response;
}
