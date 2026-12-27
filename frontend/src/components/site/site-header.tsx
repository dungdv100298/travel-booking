import clsx from "clsx";
import Link from "next/link";
import { LogoutButton } from "@/components/session/logout-button";
import { loginHref } from "@/components/session/login-link";
import { can } from "@/lib/permissions";
import { getSessionOrGuest } from "@/server/session";
import { Logo } from "./logo";

const linkClass = "flex min-h-11 items-center rounded-control px-3 text-[0.9375rem] font-medium hover:bg-current/10";

type HeaderProps = {
  returnTo?: string;
  /** Nằm đè lên ảnh đầu trang chủ. */
  overlay?: boolean;
};

export async function SiteHeader({ returnTo = "/", overlay = false }: HeaderProps) {
  const session = await getSessionOrGuest();
  const permissions = session?.user.permissions ?? [];

  return (
    <header
      className={clsx(
        "z-30 text-white [--focus-ring:white]",
        overlay ? "absolute inset-x-0 top-0" : "sticky top-0 bg-brand-600",
      )}
    >
      <div className="mx-auto flex min-h-18 max-w-page items-center justify-between gap-2 px-4">
        <Logo />
        {session ? (
          <>
            <nav aria-label="Tài khoản" className="-mr-5 hidden items-center gap-1 md:flex">
              <AccountLinks permissions={permissions} />
              <span className="max-w-48 truncate px-3 text-[0.9375rem]">{session.user.name}</span>
              <LogoutButton variant="inverse" />
            </nav>
            <details className="group relative md:hidden">
              <summary className="flex min-h-11 list-none items-center rounded-full bg-white px-5 font-semibold text-brand-700 hover:bg-brand-50 [&::-webkit-details-marker]:hidden">
                Menu
              </summary>
              <nav
                aria-label="Tài khoản"
                className="absolute right-0 mt-2 flex w-64 flex-col rounded-card bg-white p-2 text-ink shadow-float [--focus-ring:var(--color-brand-600)]"
              >
                <p className="truncate px-3 py-2 text-sm text-muted">{session.user.name}</p>
                <AccountLinks permissions={permissions} />
                <LogoutButton className="justify-start px-3" />
              </nav>
            </details>
          </>
        ) : (
          /* Route handler, nên dùng <a> thay vì <Link>. */
          <a
            href={loginHref(returnTo)}
            className="flex min-h-11 items-center rounded-full bg-white px-5 text-[0.9375rem] font-semibold text-brand-700 hover:bg-brand-50"
          >
            Đăng nhập
          </a>
        )}
      </div>
    </header>
  );
}

function AccountLinks({ permissions }: { permissions: readonly string[] }) {
  return (
    <>
      <Link href="/account/bookings" className={linkClass}>
        Đặt phòng của tôi
      </Link>
      {can(permissions, "property:write") ? (
        <Link href="/supplier/properties" className={linkClass}>
          Quản lý chỗ ở
        </Link>
      ) : null}
      {can(permissions, "property:review") ? (
        <Link href="/admin/listings" className={linkClass}>
          Duyệt chỗ ở
        </Link>
      ) : null}
    </>
  );
}
