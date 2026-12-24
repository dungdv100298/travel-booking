import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { loginHref } from "@/components/session/login-link";
import { getSession } from "./session";
import type { SessionData } from "./session-store";

/** Đường dẫn hiện tại, do src/proxy.ts gắn vào request. */
export async function currentPath(): Promise<string> {
  return (await headers()).get("x-tb-path") ?? "/";
}

export async function requireSession(): Promise<SessionData> {
  const session = await getSession();
  if (!session) {
    const returnTo = await currentPath();
    // Router của Next chuyển trang bằng fetch, mà fetch không theo được redirect sang Keycloak (CSP, CORS).
    const document = (await headers()).get("sec-fetch-dest") !== "empty";
    redirect(document ? loginHref(returnTo) : `/login?returnTo=${encodeURIComponent(returnTo)}`);
  }
  return session;
}
