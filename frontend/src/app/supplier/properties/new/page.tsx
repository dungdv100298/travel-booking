import type { Metadata } from "next";
import Link from "next/link";
import { PropertyForm } from "@/components/supplier/property-form";

export const metadata: Metadata = { title: "Thêm chỗ nghỉ mới" };

export default function NewPropertyPage() {
  return (
    <>
      <Link
        href="/supplier/properties"
        className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
      >
        Danh sách chỗ nghỉ
      </Link>
      <h1 className="mb-6 text-2xl font-bold">Thêm chỗ nghỉ mới</h1>
      <PropertyForm />
    </>
  );
}
