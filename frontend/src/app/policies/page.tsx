import type { Metadata } from "next";
import { PolicyDocument } from "@/components/policy/policy-document";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";

export const metadata: Metadata = {
  title: "Chính sách dành cho khách hàng",
  description: "Quy định về đặt phòng, giá và phí, hủy phòng, hoàn tiền, khiếu nại và dữ liệu cá nhân khi dùng TravelBook.",
  alternates: { canonical: "/policies" },
};

export default function ClientPoliciesPage() {
  return (
    <>
      <SiteHeader returnTo="/policies" />
      <main id="noi-dung" className="mx-auto w-full max-w-6xl px-4 py-8">
        <PolicyDocument id="chinh-sach-khach-hang" />
      </main>
      <SiteFooter />
    </>
  );
}
