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
import { RefundNotice } from "./refund-notice";
import { isUnpaid, useBookingPayment } from "./use-payment";

export function BookingDetail({ initial }: { initial: Booking }) {
  const { booking, remaining, holdState, payment, confirming } = useBookingPayment(initial);
  const [cancelling, setCancelling] = useState(false);

  const expired = holdState === "expired" && !confirming;
  const status = expired ? { label: "Hết hạn giữ chỗ", tone: "danger" as const } : bookingStatusLabels[booking.status];
  const canCancel = booking.canCancel && !expired && !confirming;
  const policy = cancellationPolicies[booking.cancellationPolicy];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title tabular-nums">{booking.code}</h1>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>

      {confirming ? <Alert>Đã nhận được tiền, đang xác nhận phòng cho bạn.</Alert> : null}
      {!confirming && (holdState === "holding" || holdState === "checking") ? (
        <div className="flex flex-col gap-3">
          <HoldTimer remaining={remaining} until={booking.expiresAt} />
          <LinkButton href={`/checkout/${booking.id}`} className="w-full sm:w-fit">
            Tới trang thanh toán
          </LinkButton>
        </div>
      ) : null}
      {expired ? (
        <Alert tone="warning">
          Đã hết thời gian giữ chỗ nên phòng được nhả.{isUnpaid(payment) ? " Bạn chưa bị trừ tiền." : null}
        </Alert>
      ) : null}
      <RefundNotice booking={booking} payment={payment} />
      {booking.cancellation && !expired ? (
        <Alert title={`Đã hủy lúc ${formatDateTime(booking.cancellation.at)}`}>Lý do: {booking.cancellation.reason}</Alert>
      ) : null}

      <section aria-labelledby="khach" className="card p-5 sm:p-6">
        <h2 id="khach" className="mb-3 display text-xl">
          Thông tin khách
        </h2>
        <p className="font-semibold">{booking.guest.fullName}</p>
        <p className="break-words">{booking.guest.email}</p>
        <p>{formatPhone(booking.guest.phone)}</p>
        {booking.specialRequests ? <p className="mt-2 whitespace-pre-line">Yêu cầu: {booking.specialRequests}</p> : null}
      </section>

      <section aria-labelledby="gia" className="card p-5 sm:p-6">
        <h2 id="gia" className="mb-3 display text-xl">
          Chi tiết giá
        </h2>
        <PriceBreakdown price={booking.price} rooms={booking.rooms} />
      </section>

      <section aria-labelledby="huy" className="card p-5 sm:p-6">
        <h2 id="huy" className="mb-3 display text-xl">
          Chính sách hủy: {policy.label}
        </h2>
        <ul className="list-disc pl-5">
          {policy.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="lich-su" className="card p-5 sm:p-6">
        <h2 id="lich-su" className="mb-3 display text-xl">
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

      <div className="mt-2 flex flex-wrap gap-3">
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
