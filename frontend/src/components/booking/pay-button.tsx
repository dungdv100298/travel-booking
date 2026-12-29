"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { useApi } from "@/components/session/providers";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { errorMessage, isApiError, unwrap } from "@/lib/api/error";
import type { Booking, PaymentMethod } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { bookingKey } from "./use-booking";
import { paymentKey } from "./use-payment";

/** VNPay thêm ở đợt 2, xem docs/payment-flow.md. */
const METHOD: PaymentMethod = "SIMULATOR";

export function PayButton({ booking, label, disabled }: { booking: Booking; label: string; disabled: boolean }) {
  const api = useApi();
  const queryClient = useQueryClient();
  // Mất phản hồi rồi bấm lại thì gửi key cũ, để không tạo thêm lần trả.
  const key = useRef<string>(undefined);

  const pay = useMutation({
    mutationFn: () => {
      key.current ??= crypto.randomUUID();
      return unwrap(
        api.POST("/api/v1/payments", {
          params: { header: { "Idempotency-Key": key.current } },
          body: { bookingId: booking.id, method: METHOD },
        }),
      );
    },
    onSuccess: ({ redirectUrl }) => {
      key.current = undefined;
      window.location.assign(redirectUrl);
    },
    onError: (error) => {
      // Đã trả ở tab khác, hoặc booking vừa hủy: lấy lại trạng thái thật.
      if (isApiError(error, "ALREADY_PAID") || isApiError(error, "BOOKING_NOT_PAYABLE")) {
        void queryClient.invalidateQueries({ queryKey: bookingKey(booking.id) });
        void queryClient.invalidateQueries({ queryKey: paymentKey(booking.id) });
      }
    },
  });

  return (
    <>
      <Button
        className="w-full sm:w-fit"
        onClick={() => pay.mutate()}
        disabled={disabled}
        pending={pay.isPending}
        pendingLabel="Đang mở trang thanh toán…"
      >
        {label} {formatMoney(booking.price.totalAmount)}
      </Button>
      {pay.isError ? (
        <Alert tone="error" title="Chưa mở được trang thanh toán">
          {errorMessage(pay.error)}
        </Alert>
      ) : null}
    </>
  );
}
