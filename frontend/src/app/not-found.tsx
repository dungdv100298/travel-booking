import { SiteHeader } from "@/components/site/site-header";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="noi-dung" className="mx-auto w-full max-w-3xl px-4 py-16">
        <h1 className="sr-only">Không tìm thấy trang</h1>
        <EmptyState title="Không tìm thấy trang này" action={<LinkButton href="/">Về trang chủ</LinkButton>}>
          Đường dẫn có thể đã đổi, hoặc nội dung không còn hiển thị.
        </EmptyState>
      </main>
    </>
  );
}
