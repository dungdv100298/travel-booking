import type { Metadata } from "next";
import { PolicyDocument } from "@/components/policy/policy-document";

export const metadata: Metadata = { title: "Chính sách dành cho nhà cung cấp" };

export default function SupplierPoliciesPage() {
  return <PolicyDocument id="chinh-sach-nha-cung-cap" />;
}
