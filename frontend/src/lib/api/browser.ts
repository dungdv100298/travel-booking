import createClient, { type Client } from "openapi-fetch";
import type { ApiPaths } from "./types";

export type ApiClient = Client<ApiPaths>;

/** Client cho trình duyệt: chỉ gọi BFF cùng origin, không bao giờ gọi thẳng gateway. */
export function createBrowserApi(csrfToken: string | null): ApiClient {
  // Khi render ở server, hook chỉ cần có client; TanStack Query không gửi request ở đó.
  const origin = typeof window === "undefined" ? "http://ssr.invalid" : window.location.origin;
  return createClient<ApiPaths>({
    baseUrl: `${origin}/api/bff`,
    headers: csrfToken ? { "x-csrf-token": csrfToken } : undefined,
    credentials: "same-origin",
    // Tra cứu lúc gọi để MSW và bản vá fetch có hiệu lực.
    fetch: (request) => globalThis.fetch(request),
  });
}
