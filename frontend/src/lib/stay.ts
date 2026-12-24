import { addDays, isIsoDate, nightsBetween, todayInVietnam } from "./dates";

export const MAX_NIGHTS = 30;
export const MAX_ROOMS = 10;
export const MAX_GUESTS = 20;

export type Occupancy = { adults: number; children: number; rooms: number };
export type StayDates = { checkIn: string; checkOut: string };
export type Stay = Occupancy & StayDates;

export type RawSearchParams = Record<string, string | string[] | undefined>;

export function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function all(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return (Array.isArray(value) ? value : [value]).filter((item) => item !== "");
}

function integer(value: string | undefined, min: number, max: number, fallback: number): number {
  if (!value || !/^\d+$/.test(value)) return fallback;
  return Math.min(max, Math.max(min, Number(value)));
}

/** Lý do khoảng ngày không dùng được, hoặc null nếu hợp lệ. */
export function stayDatesError(checkIn: string, checkOut: string, today = todayInVietnam()): string | null {
  if (!isIsoDate(checkIn) || !isIsoDate(checkOut)) return "Ngày không hợp lệ. Hãy chọn lại.";
  if (checkIn < today) return "Ngày nhận phòng đã qua. Hãy chọn ngày khác.";
  if (checkOut <= checkIn) return "Ngày trả phòng phải sau ngày nhận phòng.";
  if (nightsBetween(checkIn, checkOut) > MAX_NIGHTS) return `Mỗi lần đặt tối đa ${MAX_NIGHTS} đêm.`;
  return null;
}

export type ParsedStay = {
  occupancy: Occupancy;
  dates: StayDates | null;
  /** Có ngày trên URL nhưng không dùng được. */
  datesError: string | null;
};

export function parseStay(params: RawSearchParams, today?: string): ParsedStay {
  const occupancy = {
    adults: integer(first(params.adults), 1, MAX_GUESTS, 2),
    children: integer(first(params.children), 0, MAX_GUESTS, 0),
    rooms: integer(first(params.rooms), 1, MAX_ROOMS, 1),
  };
  const checkIn = first(params.checkin);
  const checkOut = first(params.checkout);
  if (!checkIn && !checkOut) return { occupancy, dates: null, datesError: null };
  const datesError = stayDatesError(checkIn ?? "", checkOut ?? "", today);
  return { occupancy, dates: datesError ? null : { checkIn: checkIn!, checkOut: checkOut! }, datesError };
}

export function stayParams(occupancy: Occupancy, dates: StayDates | null): URLSearchParams {
  const params = new URLSearchParams();
  if (dates) {
    params.set("checkin", dates.checkIn);
    params.set("checkout", dates.checkOut);
  }
  params.set("adults", String(occupancy.adults));
  if (occupancy.children > 0) params.set("children", String(occupancy.children));
  if (occupancy.rooms > 1) params.set("rooms", String(occupancy.rooms));
  return params;
}

type CalendarDay = { date: string; status: string; availableRooms: number; price: number | null };

/** Các kỳ gần nhất còn đủ phòng liên tục `nights` đêm, không chồng nhau. */
export function findNearestStays(
  days: readonly CalendarDay[],
  nights: number,
  rooms: number,
  limit = 2,
): (StayDates & { averagePrice: number })[] {
  const found: (StayDates & { averagePrice: number })[] = [];
  let run: CalendarDay[] = [];
  for (const day of days) {
    const usable = day.status === "AVAILABLE" && day.availableRooms >= rooms && day.price !== null;
    run = usable ? [...run, day] : [];
    if (run.length === nights) {
      const checkIn = run[0]!.date;
      const total = run.reduce((sum, item) => sum + (item.price ?? 0), 0);
      found.push({ checkIn, checkOut: addDays(checkIn, nights), averagePrice: Math.round(total / nights) });
      if (found.length === limit) break;
      run = [];
    }
  }
  return found;
}
