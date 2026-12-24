import type { PropertyStatus } from "@/lib/api/types";

/** Dùng ở cả Server và Client Component nên không đặt trong file "use client". */
export const queueTabs: { status: PropertyStatus; slug: string; label: string; empty: string }[] = [
  { status: "PENDING_REVIEW", slug: "cho-duyet", label: "Chờ duyệt", empty: "Không còn chỗ nghỉ nào chờ duyệt" },
  { status: "APPROVED", slug: "da-duyet", label: "Đã duyệt", empty: "Chưa có chỗ nghỉ nào được duyệt" },
  { status: "REJECTED", slug: "tu-choi", label: "Từ chối", empty: "Chưa có chỗ nghỉ nào bị từ chối" },
];
