import type { Metadata } from "next";
import { connection } from "next/server";
import { LoginRedirect } from "@/components/session/login-redirect";
import { loginHref } from "@/components/session/login-link";
import { safeReturnTo } from "@/lib/return-to";
import { first } from "@/lib/stay";

export const metadata: Metadata = { title: "Đăng nhập", robots: { index: false } };

/** Trạm chuyển cho điều hướng phía client, xem requireSession trong src/server/guard.ts. */
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  await connection();
  return <LoginRedirect href={loginHref(safeReturnTo(first((await searchParams).returnTo)))} />;
}
