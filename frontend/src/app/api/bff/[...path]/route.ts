import type { NextRequest } from "next/server";
import { toGatewayPath } from "@/server/bff-path";
import { clientIp } from "@/server/client-ip";
import { isCsrfValid, isSafeMethod } from "@/server/csrf";
import { env } from "@/server/env";
import { gatewayFetch } from "@/server/gateway";
import { problem } from "@/server/problem";
import { getSession } from "@/server/session";

const MAX_BODY_BYTES = 1024 * 1024;
const REQUEST_HEADERS = ["content-type", "idempotency-key", "traceparent"];
const RESPONSE_HEADERS = ["content-type", "retry-after"];

function pick(source: Headers, names: readonly string[]): Headers {
  const result = new Headers();
  for (const name of names) {
    const value = source.get(name);
    if (value) result.set(name, value);
  }
  return result;
}

/** Cầu nối duy nhất từ trình duyệt tới gateway: đổi cookie session thành access token. */
async function handle(request: NextRequest, context: RouteContext<"/api/bff/[...path]">): Promise<Response> {
  const path = toGatewayPath((await context.params).path, request.nextUrl.search);
  if (!path) return problem(404, "NOT_FOUND", "Không tìm thấy API này.");

  let session;
  try {
    session = await getSession();
  } catch {
    return problem(503, "SESSION_UNAVAILABLE", "Chưa kiểm tra được phiên đăng nhập. Hãy thử lại sau ít phút.");
  }

  const safe = isSafeMethod(request.method);
  if (!safe) {
    if (!session) return problem(401, "UNAUTHENTICATED", "Phiên đăng nhập đã hết. Hãy đăng nhập lại.");
    if (!isCsrfValid(request.headers, env().APP_ORIGIN, session.csrfToken)) {
      return problem(403, "CSRF_INVALID", "Yêu cầu không hợp lệ. Hãy tải lại trang rồi thử lại.");
    }
  }

  const body = safe ? undefined : await request.arrayBuffer();
  if (body && body.byteLength > MAX_BODY_BYTES) {
    return problem(413, "PAYLOAD_TOO_LARGE", "Dữ liệu gửi lên quá lớn.");
  }

  try {
    const upstreamHeaders = pick(request.headers, REQUEST_HEADERS);
    upstreamHeaders.set("accept", "application/json, application/problem+json");
    if (session) upstreamHeaders.set("authorization", `Bearer ${session.accessToken}`);
    const ip = clientIp(request.headers.get("x-forwarded-for"));
    if (ip) upstreamHeaders.set("x-forwarded-for", ip);

    const upstream = await gatewayFetch(new URL(path, env().GATEWAY_URL), {
      method: request.method,
      headers: upstreamHeaders,
      body: body && body.byteLength > 0 ? body : undefined,
    });
    const headers = pick(upstream.headers, RESPONSE_HEADERS);
    headers.set("cache-control", "no-store");
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    console.error(JSON.stringify({ level: "error", msg: "gateway", path: path.split("?")[0], error: String(error) }));
    return timedOut
      ? problem(504, "GATEWAY_TIMEOUT", "Hệ thống phản hồi quá lâu. Hãy thử lại.")
      : problem(502, "GATEWAY_UNAVAILABLE", "Hệ thống đang không phản hồi. Hãy thử lại sau ít phút.");
  }
}

export { handle as DELETE, handle as GET, handle as PATCH, handle as POST, handle as PUT };
