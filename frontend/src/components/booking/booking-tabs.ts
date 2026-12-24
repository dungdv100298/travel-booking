import type { BookingGroup } from "@/lib/api/types";

/** Dùng ở cả Server và Client Component nên không đặt trong file "use client". */
export const bookingTabs: { group: BookingGroup; slug: string; label: string; empty: string }[] = [
  { group: "UPCOMING", slug: "sap-toi", label: "Sắp tới", empty: "Bạn chưa có chuyến đi nào sắp tới" },
  { group: "STAYING", slug: "dang-o", label: "Đang ở", empty: "Bạn không có đặt phòng nào đang ở" },
  { group: "PAST", slug: "da-qua", label: "Đã qua", empty: "Chưa có chuyến đi nào đã qua" },
  { group: "CANCELLED", slug: "da-huy", label: "Đã hủy", empty: "Không có đặt phòng nào bị hủy" },
];
