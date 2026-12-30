import Link from "next/link";
import { Logo } from "./logo";

const linkClass = "flex min-h-11 items-center rounded-lg font-medium hover:underline";

/** `area`: cổng đang mở, để dẫn tới đúng bản chính sách. */
export function SiteFooter({ area = "client" }: { area?: "client" | "supplier" }) {
  return (
    <footer className="mt-auto bg-brand-900 text-white [--focus-ring:var(--color-sun-400)]">
      <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-x-10 gap-y-4 px-4 py-9">
        <div className="flex flex-col gap-1">
          <Logo />
          <p className="text-sm text-brand-100">Giá hiển thị bằng đồng Việt Nam, giờ theo múi giờ Việt Nam.</p>
        </div>
        <nav aria-label="Chân trang" className="flex flex-wrap gap-x-7">
          <Link href="/search" className={linkClass}>
            Tìm chỗ nghỉ
          </Link>
          <Link href="/account/bookings" className={linkClass}>
            Đặt phòng của tôi
          </Link>
          <Link href={area === "supplier" ? "/supplier/policies" : "/policies"} className={linkClass}>
            {area === "supplier" ? "Chính sách nhà cung cấp" : "Chính sách khách hàng"}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
