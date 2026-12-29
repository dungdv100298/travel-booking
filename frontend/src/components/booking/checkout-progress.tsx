"use client";

import type { Booking } from "@/lib/api/types";
import { CheckoutSteps } from "./checkout-steps";
import { useBooking } from "./use-booking";

/** Dùng chung dữ liệu với HoldPanel nên tự chuyển bước khi booking được xác nhận. */
export function CheckoutProgress({ initial }: { initial: Booking }) {
  const { booking } = useBooking(initial);
  const waiting = booking.status === "PENDING" || booking.status === "CANCELLED" || booking.status === "REFUNDED";
  return <CheckoutSteps current={waiting ? 1 : 2} />;
}
