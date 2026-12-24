import type { BadgeTone } from "@/components/ui/feedback";
import type { Address, BookingStatus, CancellationPolicy, DayOfWeek, PropertyStatus, PropertyType } from "./api/types";

export const propertyTypeLabels: Record<PropertyType, string> = {
  HOTEL: "Khách sạn",
  HOMESTAY: "Homestay",
  VILLA: "Villa",
  RESORT: "Resort",
  APARTMENT: "Căn hộ",
};

export const propertyStatusLabels: Record<PropertyStatus, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: "Bản nháp", tone: "neutral" },
  PENDING_REVIEW: { label: "Đang duyệt", tone: "warning" },
  APPROVED: { label: "Đang hoạt động", tone: "success" },
  REJECTED: { label: "Bị từ chối", tone: "danger" },
};

export const bookingStatusLabels: Record<BookingStatus, { label: string; tone: BadgeTone }> = {
  PENDING: { label: "Đang giữ chỗ", tone: "warning" },
  PENDING_SUPPLIER: { label: "Chờ chỗ nghỉ xác nhận", tone: "warning" },
  CONFIRMED: { label: "Đã xác nhận", tone: "success" },
  CHECKED_IN: { label: "Đang ở", tone: "brand" },
  CHECKED_OUT: { label: "Đã hoàn thành", tone: "neutral" },
  CANCELLED: { label: "Đã hủy", tone: "danger" },
  NO_SHOW: { label: "Không đến", tone: "neutral" },
  REFUNDED: { label: "Đã hoàn tiền", tone: "neutral" },
};

/** Tỷ lệ hoàn theo mục 2.1 business rules; phí dịch vụ không hoàn. */
export const cancellationPolicies: Record<CancellationPolicy, { label: string; rules: string[] }> = {
  FLEXIBLE: {
    label: "Linh hoạt",
    rules: [
      "Hủy trước ngày nhận phòng từ 7 ngày: hoàn 100%",
      "Hủy trước 2 đến 6 ngày: hoàn 50%",
      "Hủy trước 0 đến 1 ngày hoặc không đến: không hoàn",
    ],
  },
  MODERATE: {
    label: "Vừa phải",
    rules: ["Hủy trước ngày nhận phòng từ 7 ngày: hoàn 100%", "Hủy muộn hơn hoặc không đến: không hoàn"],
  },
  STRICT: {
    label: "Nghiêm ngặt",
    rules: ["Hủy trước ngày nhận phòng từ 7 ngày: hoàn 50%", "Hủy muộn hơn hoặc không đến: không hoàn"],
  },
  NON_REFUNDABLE: { label: "Không hoàn tiền", rules: ["Không hoàn tiền trong mọi trường hợp khách hủy"] },
};

export const dayOfWeekLabels: Record<DayOfWeek, string> = {
  MONDAY: "T2",
  TUESDAY: "T3",
  WEDNESDAY: "T4",
  THURSDAY: "T5",
  FRIDAY: "T6",
  SATURDAY: "T7",
  SUNDAY: "CN",
};

export function formatAddress({ street, ward, district, city }: Address): string {
  return [street, ward, district, city].filter(Boolean).join(", ");
}

export function guestsLabel(adults: number, children: number): string {
  return children > 0 ? `${adults} người lớn, ${children} trẻ em` : `${adults} người lớn`;
}
