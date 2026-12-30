import type { Metadata } from "next";
import { Forbidden } from "@/components/site/forbidden";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { can } from "@/lib/permissions";
import { requireSession } from "@/server/guard";

export const metadata: Metadata = { title: "Quản lý chỗ nghỉ", robots: { index: false } };

export default async function SupplierLayout({ children }: LayoutProps<"/supplier">) {
  const session = await requireSession();
  return (
    <>
      <SiteHeader />
      {can(session.user.permissions, "property:write") ? (
        <main id="noi-dung" className="mx-auto w-full max-w-6xl px-4 py-8">
          {children}
        </main>
      ) : (
        <Forbidden area="khu vực dành cho chủ chỗ nghỉ" />
      )}
      <SiteFooter area="supplier" />
    </>
  );
}
