import { BedDouble } from "lucide-react";
import Link from "next/link";
import { LogoutButton } from "@/components/session/logout-button";
import { loginHref } from "@/components/session/login-link";
import { can } from "@/lib/permissions";
import { getSessionOrGuest } from "@/server/session";

const linkClass =
  "flex min-h-11 items-center rounded-lg px-3 text-[0.9375rem] font-medium hover:bg-surface";

export function Logo({ suffix }: { suffix?: string }) {
  return (
    <Link href="/" className="flex min-h-11 items-center gap-2 text-lg font-bold text-brand-700">
      <BedDouble aria-hidden className="size-6" />
      TravelBook{suffix ? <span className="font-medium text-muted">{suffix}</span> : null}
    </Link>
  );
}

export async function SiteHeader({ returnTo = "/" }: { returnTo?: string }) {
  const session = await getSessionOrGuest();
  const permissions = session?.user.permissions ?? [];

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white">
      <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-2 px-4">
        <Logo />
        {session ? (
          <>
            <nav aria-label="Tài khoản" className="hidden items-center gap-1 md:flex">
              <AccountLinks permissions={permissions} />
              <span className="max-w-48 truncate px-3 text-[0.9375rem] text-muted">Xin chào, {session.user.name}</span>
              <LogoutButton />
            </nav>
            <details className="group relative md:hidden">
              <summary className="flex min-h-11 list-none items-center rounded-lg border border-control px-4 font-medium [&::-webkit-details-marker]:hidden">
                Menu
              </summary>
              <nav
                aria-label="Tài khoản"
                className="absolute right-0 mt-2 flex w-64 flex-col rounded-xl border border-line bg-white p-2 shadow-lg"
              >
                <p className="truncate px-3 py-2 text-sm text-muted">Xin chào, {session.user.name}</p>
                <AccountLinks permissions={permissions} />
                <LogoutButton className="justify-start px-3" />
              </nav>
            </details>
          </>
        ) : (
          /* Route handler, nên dùng <a> thay vì <Link>. */
          <a
            href={loginHref(returnTo)}
            className="flex min-h-11 items-center rounded-lg border border-control px-4 text-[0.9375rem] font-semibold hover:bg-surface"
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
