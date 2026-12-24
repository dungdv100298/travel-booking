import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";

export function Forbidden({ area }: { area: string }) {
  return (
    <main id="noi-dung" className="mx-auto w-full max-w-3xl px-4 py-16">
      <h1 className="sr-only">Không có quyền truy cập</h1>
      <EmptyState
        title={`Tài khoản của bạn không có quyền vào ${area}`}
        action={<LinkButton href="/">Về trang chủ</LinkButton>}
      >
        Đăng xuất rồi đăng nhập bằng tài khoản khác nếu bạn cần dùng khu vực này.
      </EmptyState>
    </main>
  );
}
