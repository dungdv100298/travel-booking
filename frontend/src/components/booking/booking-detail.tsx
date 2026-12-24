"use client";

import { useState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/feedback";
import type { Booking } from "@/lib/api/types";
import { formatDateTime } from "@/lib/dates";
import { bookingStatusLabels, cancellationPolicies } from "@/lib/labels";
import { formatPhone } from "@/lib/phone";
import { CancelBookingDialog } from "./cancel-booking-dialog";
import { HoldTimer } from "./hold-timer";
import { PriceBreakdown } from "./price-breakdown";
import { useBooking } from "./use-booking";

export function BookingDetail({ initial }: { initial: Booking }) {
  const { booking, remaining, holdState } = useBooking(initial);
  const [cancelling, setCancelling] = useState(false);

  const expired = holdState === "expired";
  const status = expired ? { label: "Hết hạn giữ chỗ", tone: "danger" as const } : bookingStatusLabels[booking.status];
  const canCancel = booking.canCancel && !expired;
  const policy = cancellationPolicies[booking.cancellationPolicy];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tabular-nums">{booking.code}</h1>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>

      {holdState === "holding" || holdState === "checking" ? (
        <div className="flex flex-col gap-3">
          <HoldTimer remaining={remaining} />
          <Alert tone="warning">Chưa hỗ trợ thanh toán trực tuyến. Hết thời gian giữ chỗ, phòng sẽ tự động nhả.</Alert>
        </div>
      ) : null}
      {expired ? <Alert tone="warning">Đã hết thời gian giữ chỗ nên phòng được nhả. Bạn chưa bị trừ tiền.</Alert> : null}
      {booking.cancellation && !expired ? (
        <Alert title={`Đã hủy lúc ${formatDateTime(booking.cancellation.at)}`}>Lý do: {booking.cancellation.reason}</Alert>
      ) : null}

      <section aria-labelledby="khach">
        <h2 id="khach" className="mb-2 text-lg font-bold">
          Thông tin khách
        </h2>
        <p className="font-semibold">{booking.guest.fullName}</p>
        <p className="break-words">{booking.guest.email}</p>
        <p>{formatPhone(booking.guest.phone)}</p>
        {booking.specialRequests ? <p className="mt-2 whitespace-pre-line">Yêu cầu: {booking.specialRequests}</p> : null}
      </section>

      <section aria-labelledby="gia">
        <h2 id="gia" className="mb-2 text-lg font-bold">
          Chi tiết giá
        </h2>
        <PriceBreakdown price={booking.price} rooms={booking.rooms} />
      </section>

      <section aria-labelledby="huy">
        <h2 id="huy" className="mb-2 text-lg font-bold">
          Chính sách hủy: {policy.label}
        </h2>
        <ul className="list-disc pl-5">
          {policy.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="lich-su">
        <h2 id="lich-su" className="mb-2 text-lg font-bold">
          Lịch sử trạng thái
        </h2>
        <ol className="flex flex-col gap-2 border-l-2 border-line pl-4">
          {booking.statusHistory.map((change) => (
            <li key={`${change.at}-${change.status}`}>
              <span className="text-sm text-muted tabular-nums">{formatDateTime(change.at)}</span>
              <p className="font-medium">
                {bookingStatusLabels[change.status].label}
                {change.reason ? <span className="font-normal text-muted">, {change.reason}</span> : null}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <div className="flex flex-wrap gap-3">
        {canCancel ? (
          <Button variant="danger" onClick={() => setCancelling(true)}>
            Hủy đặt phòng
          </Button>
        ) : null}
        <LinkButton href={`/property/${booking.property.slug}`} variant="secondary">
          Xem chỗ nghỉ
        </LinkButton>
      </div>
      {cancelling && canCancel ? <CancelBookingDialog booking={booking} onClose={() => setCancelling(false)} /> : null}
    </div>
  );
}
