"use client";

import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/components/session/providers";
import { unwrap } from "@/lib/api/error";
import type { Booking } from "@/lib/api/types";
import { useCountdown } from "./use-countdown";

type Snapshot = { booking: Booking; clockOffsetMs: number | null };

export function snapshot(booking: Booking): Snapshot {
  return { booking, clockOffsetMs: Date.parse(booking.serverTime) - Date.now() };
}

export const bookingKey = (id: number) => ["booking", id] as const;

/** `expired`: qua hạn giữ chỗ, kể cả khi job của server chưa kịp đổi trạng thái. */
export type HoldState = "checking" | "holding" | "expired" | "closed";

export function holdStateOf(booking: Booking, remaining: number | null): HoldState {
  if (booking.status === "CANCELLED") return booking.cancellation?.by === "SYSTEM" ? "expired" : "closed";
  if (booking.status !== "PENDING") return "closed";
  if (remaining === null) return "checking";
  return remaining > 0 ? "holding" : "expired";
}

/** Trạng thái booking lấy từ server, làm mới khi mở trang và khi quay lại tab. */
export function useBooking(initial: Booking) {
  const api = useApi();
  const query = useQuery({
    queryKey: bookingKey(initial.id),
    queryFn: async ({ signal }) =>
      snapshot(
        await unwrap(api.GET("/api/v1/bookings/{bookingId}", { params: { path: { bookingId: initial.id } }, signal })),
      ),
    // Dữ liệu render từ server đến trễ một khoảng không rõ, nên chưa suy ra được độ lệch giờ.
    initialData: { booking: initial, clockOffsetMs: null } satisfies Snapshot as Snapshot,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });

  const { booking, clockOffsetMs } = query.data;
  const offset = clockOffsetMs ?? (query.isError ? 0 : null);
  const remaining = useCountdown(booking.status === "PENDING" ? booking.expiresAt : null, offset);
  return { booking, remaining, holdState: holdStateOf(booking, remaining), refetch: query.refetch };
}
