import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/site-header";
import { loginHref } from "@/components/session/login-link";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";

export const metadata: Metadata = { title: "Chưa đăng nhập được", robots: { index: false } };

const messages: Record<string, string> = {
  expired: "Lượt đăng nhập đã quá hạn hoặc được mở từ trình duyệt khác. Hãy đăng nhập lại.",
  unavailable: "Dịch vụ đăng nhập đang không phản hồi. Hãy thử lại sau ít phút.",
  failed: "Không hoàn tất được đăng nhập. Hãy thử lại.",
};

export default async function LoginErrorPage({ searchParams }: PageProps<"/login-error">) {
  const { reason } = await searchParams;
  return (
    <>
      <SiteHeader />
      <main id="noi-dung" className="mx-auto w-full max-w-3xl px-4 py-16">
        <h1 className="sr-only">Chưa đăng nhập được</h1>
        <EmptyState
          title="Chưa đăng nhập được"
          action={
            <>
              <a
                href={loginHref("/")}
                className="inline-flex min-h-11 items-center rounded-lg bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700"
              >
                Đăng nhập lại
              </a>
              <LinkButton href="/" variant="secondary">
                Về trang chủ
              </LinkButton>
            </>
          }
        >
          {messages[typeof reason === "string" ? reason : "failed"] ?? messages.failed}
        </EmptyState>
      </main>
    </>
  );
}
