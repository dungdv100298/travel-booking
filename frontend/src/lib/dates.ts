/** Ngày lưu trú là chuỗi "YYYY-MM-DD", không gắn múi giờ. Timestamp hiển thị theo giờ Việt Nam. */
export const TIME_ZONE = "Asia/Ho_Chi_Minh";

const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const WEEKDAYS = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

function toUtc(date: string): number {
  const match = ISO_DATE.exec(date);
  if (!match) return Number.NaN;
  const [, year, month, day] = match.map(Number) as [number, number, number, number];
  const time = Date.UTC(year, month - 1, day);
  // Loại ngày không tồn tại như 2027-02-30.
  return new Date(time).toISOString().startsWith(date) ? time : Number.NaN;
}

export function isIsoDate(value: string): boolean {
  return !Number.isNaN(toUtc(value));
}

export function addDays(date: string, days: number): string {
  return new Date(toUtc(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function nightsBetween(checkin: string, checkout: string): number {
  return Math.round((toUtc(checkout) - toUtc(checkin)) / DAY_MS);
}

/** 20/01/2027 */
export function formatDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

/** Thứ Tư, 20/01/2027 */
export function formatDateWithWeekday(date: string): string {
  return `${WEEKDAYS[new Date(toUtc(date)).getUTCDay()]}, ${formatDate(date)}`;
}

/** Hôm nay theo giờ Việt Nam. */
export function todayInVietnam(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** 20/01/2027 09:32 theo giờ Việt Nam. */
export function formatDateTime(timestamp: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(timestamp));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

/** Cầu nối với thư viện lịch, vốn dùng Date theo giờ máy. */
export function isoToLocalDate(date: string): Date {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, day);
}

export function localDateToIso(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Tháng dạng "YYYY-MM". */
export function addMonths(month: string, delta: number): string {
  const [year, index] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, index - 1 + delta, 1)).toISOString().slice(0, 7);
}

export function monthRange(month: string): { first: string; last: string; days: number } {
  const first = `${month}-01`;
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  return { first, last, days: nightsBetween(first, last) + 1 };
}

/** 0 = Thứ Hai … 6 = Chủ Nhật. */
export function mondayIndex(date: string): number {
  return (new Date(toUtc(date)).getUTCDay() + 6) % 7;
}
