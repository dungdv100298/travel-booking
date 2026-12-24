import "server-only";
import { ApiError, unwrap } from "@/lib/api/error";
import type { Booking } from "@/lib/api/types";
import { parseId } from "@/lib/ids";
import { requestApi } from "./gateway";
import type { SessionData } from "./session-store";

/** null khi không có booking, hoặc booking thuộc về người khác (API trả 404 cho cả hai). */
export async function getMyBooking(session: SessionData, rawId: string): Promise<Booking | null> {
  const bookingId = parseId(rawId);
  if (bookingId === null) return null;
  const api = await requestApi(session);
  try {
    return await unwrap(
      api.GET("/api/v1/bookings/{bookingId}", { params: { path: { bookingId } } }),
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}
