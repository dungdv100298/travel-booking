import type { Metadata } from "next";
import { Forbidden } from "@/components/site/forbidden";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { can } from "@/lib/permissions";
import { requireSession } from "@/server/guard";

export const metadata: Metadata = { title: "Duyệt chỗ nghỉ", robots: { index: false } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const session = await requireSession();
  return (
    <>
      <SiteHeader />
      {can(session.user.permissions, "property:review") ? (
        <main id="noi-dung" className="mx-auto w-full max-w-5xl px-4 py-6">
          {children}
        </main>
      ) : (
        <Forbidden area="khu vực duyệt chỗ nghỉ" />
      )}
      <SiteFooter />
    </>
  );
}
