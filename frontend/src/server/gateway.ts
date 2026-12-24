import "server-only";
import { headers } from "next/headers";
import createClient, { type Client } from "openapi-fetch";
import type { ApiPaths } from "@/lib/api/types";
import { clientIp } from "./client-ip";
import { env } from "./env";
import type { SessionData } from "./session-store";

const TIMEOUT_MS = 10_000;

/** `cache: "no-store"`: việc cache do "use cache" quyết định, không phải fetch. */
export function gatewayFetch(input: Request | URL, init: RequestInit = {}): Promise<Response> {
  return fetch(input, {
    ...init,
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

function client(extraHeaders: Record<string, string>): Client<ApiPaths> {
  return createClient<ApiPaths>({
    baseUrl: env().GATEWAY_URL,
    headers: extraHeaders,
    fetch: (request) => gatewayFetch(request),
  });
}

/** Dùng trong hàm "use cache": không được đọc dữ liệu của request. */
export function sharedApi(): Client<ApiPaths> {
  return client({});
}

/** Dùng khi render theo request, chuyển tiếp IP của khách và token nếu có. */
export async function requestApi(session?: SessionData): Promise<Client<ApiPaths>> {
  const ip = clientIp((await headers()).get("x-forwarded-for"));
  return client({
    ...(ip ? { "x-forwarded-for": ip } : {}),
    ...(session ? { authorization: `Bearer ${session.accessToken}` } : {}),
  });
}
