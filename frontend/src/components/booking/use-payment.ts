"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useApi } from "@/components/session/providers";
import { isApiError, unwrap } from "@/lib/api/error";
import type { Booking, Payment } from "@/lib/api/types";
import { useBooking } from "./use-booking";

export const paymentKey = (bookingId: number) => ["payment", bookingId] as const;

/** `undefined` là chưa biết (đang tải hoặc lỗi), `null` là khách chưa bấm thanh toán lần nào. */
export type PaymentInfo = Payment | null | undefined;

type PaidPayment = Payment & { status: Exclude<Payment["status"], "PENDING"> };

export function isPaid(payment: PaymentInfo): payment is PaidPayment {
  return Boolean(payment && payment.status !== "PENDING");
}

/** Chắc chắn chưa có đồng nào bị trừ. Lần trả còn dở hoặc chưa tải được thì không dám khẳng định. */
export function isUnpaid(payment: PaymentInfo): boolean {
  return payment === null || payment?.lastAttempt.status === "FAILED";
}

/**
 * Cổng thanh toán báo kết quả cho server chứ không cho trình duyệt, nên khách quay về vẫn phải chờ.
 * `returned`: khách vừa từ cổng thanh toán về.
 */
export function isConfirming(booking: Booking, payment: PaymentInfo, returned: boolean): boolean {
  if (booking.status !== "PENDING") return false;
  return isPaid(payment) || (returned && (payment === undefined || payment?.lastAttempt.status === "PENDING"));
}

export function isRefunding(booking: Booking, payment: PaymentInfo): boolean {
  return (
    isPaid(payment) &&
    ((booking.status === "CANCELLED" && payment.status === "COMPLETED") ||
      payment.refunds.some((refund) => refund.status === "PROCESSING"))
  );
}

const CONFIRMING_POLL_MS = 2_000;
const REFUNDING_POLL_MS = 10_000;

/** Booking kèm thanh toán; tự hỏi lại server trong lúc chờ xác nhận hoặc chờ hoàn tiền. */
export function useBookingPayment(initial: Booking, returned = false) {
  const api = useApi();
  const hold = useBooking(initial);
  const query = useQuery({
    queryKey: paymentKey(initial.id),
    queryFn: async ({ signal }): Promise<Payment | null> => {
      try {
        return await unwrap(api.GET("/api/v1/payments", { params: { query: { bookingId: initial.id } }, signal }));
      } catch (error) {
        if (isApiError(error, "NOT_FOUND")) return null;
        throw error;
      }
    },
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });

  const payment: PaymentInfo = query.data;
  const confirming = isConfirming(hold.booking, payment, returned);
  const pollMs = confirming
    ? CONFIRMING_POLL_MS
    : isRefunding(hold.booking, payment)
      ? REFUNDING_POLL_MS
      : null;
  const { refetch: refetchBooking } = hold;
  const { refetch: refetchPayment } = query;
  useEffect(() => {
    if (pollMs === null) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void refetchBooking();
      void refetchPayment();
    }, pollMs);
    return () => clearInterval(timer);
  }, [pollMs, refetchBooking, refetchPayment]);

  return { ...hold, payment, confirming };
}
