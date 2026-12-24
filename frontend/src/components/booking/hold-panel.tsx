"use client";

import { useState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import type { Booking } from "@/lib/api/types";
import { formatDateTime } from "@/lib/dates";
import { bookingStatusLabels } from "@/lib/labels";
import { stayParams } from "@/lib/stay";
import { CancelBookingDialog } from "./cancel-booking-dialog";
import { HoldTimer } from "./hold-timer";
import { useBooking } from "./use-booking";

function retryHref(booking: Booking): string {
  const params = stayParams(booking, booking);
  params.set("property", booking.property.slug);
  params.set("roomType", String(booking.roomType.id));
  return `/checkout?${params}`;
}

export function HoldPanel({ initial }: { initial: Booking }) {
  const { booking, remaining, holdState } = useBooking(initial);
  const [cancelling, setCancelling] = useState(false);

  if (holdState === "closed") {
    return (
      <Alert title={bookingStatusLabels[booking.status].label}>
        <p>
          {booking.status === "CANCELLED" ? "Bạn đã hủy giữ chỗ này. Phòng đã được nhả." : `Mã đặt phòng: ${booking.code}`}
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <LinkButton href={`/account/bookings/${booking.id}`} variant="secondary">
            Xem chi tiết
          </LinkButton>
          <LinkButton href="/search">Tìm phòng khác</LinkButton>
        </div>
      </Alert>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <HoldTimer remaining={remaining} />
      <div>
        <p className="text-muted">Mã đặt phòng</p>
        <p className="text-xl font-bold tabular-nums">{booking.code}</p>
      </div>

      <section aria-labelledby="thanh-toan" className="flex flex-col gap-3">
        <h2 id="thanh-toan" className="text-xl font-bold">
          Thanh toán
        </h2>
        <Alert tone="warning" title="Chưa hỗ trợ thanh toán trực tuyến">
          <p>
            Hệ thống chưa kết nối cổng thanh toán nên bạn chưa thể hoàn tất đặt phòng.
            {booking.expiresAt ? ` Phòng được giữ tới ${formatDateTime(booking.expiresAt)}, sau đó tự động nhả.` : ""} Bạn
            chưa bị trừ tiền.
          </p>
        </Alert>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row">
        <LinkButton href={`/account/bookings/${booking.id}`} variant="secondary">
          Xem chi tiết đặt phòng
        </LinkButton>
        <Button variant="ghost" onClick={() => setCancelling(true)} disabled={holdState !== "holding"}>
          Hủy giữ chỗ
        </Button>
      </div>

      {cancelling && holdState === "holding" ? (
        <CancelBookingDialog booking={booking} onClose={() => setCancelling(false)} />
      ) : null}

      {holdState === "expired" ? (
        <Dialog title="Thời gian giữ chỗ đã hết" dismissible={false} onClose={() => undefined}>
          <p className="mb-5">Phòng có thể đã được đặt bởi người khác. Bạn chưa bị trừ tiền.</p>
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
            <LinkButton href={`/search?${stayParams(booking, booking)}`} variant="secondary">
              Tìm phòng khác
            </LinkButton>
            <LinkButton href={retryHref(booking)} prefetch={false}>
              Thử lại từ đầu
            </LinkButton>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
