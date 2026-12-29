"use client";

import { useState } from "react";
import { Button, LinkButton, Spinner } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import type { Booking } from "@/lib/api/types";
import { bookingStatusLabels } from "@/lib/labels";
import { stayParams } from "@/lib/stay";
import { CancelBookingDialog } from "./cancel-booking-dialog";
import { HoldTimer } from "./hold-timer";
import { PayButton } from "./pay-button";
import { RefundNotice } from "./refund-notice";
import { isPaid, isUnpaid, useBookingPayment, type PaymentInfo } from "./use-payment";

function retryHref(booking: Booking): string {
  const params = stayParams(booking, booking);
  params.set("property", booking.property.slug);
  params.set("roomType", String(booking.roomType.id));
  return `/checkout?${params}`;
}

/** `returned`: khách vừa từ trang của cổng thanh toán về. */
export function HoldPanel({ initial, returned = false }: { initial: Booking; returned?: boolean }) {
  const [waiting, setWaiting] = useState(returned);
  const { booking, remaining, holdState, payment, confirming } = useBookingPayment(initial, waiting);
  const [cancelling, setCancelling] = useState(false);

  if (confirming) {
    return <Confirming paid={isPaid(payment)} onRetry={() => setWaiting(false)} />;
  }

  if (holdState === "closed" || (holdState === "expired" && isPaid(payment))) {
    const cancelled = booking.status === "CANCELLED" || booking.status === "REFUNDED";
    return (
      <div className="flex flex-col gap-4">
        {cancelled ? (
          <Alert title={bookingStatusLabels[booking.status].label}>
            {booking.cancellation?.by === "SYSTEM"
              ? "Đã hết thời gian giữ chỗ nên phòng được nhả."
              : "Bạn đã hủy giữ chỗ này. Phòng đã được nhả."}
          </Alert>
        ) : (
          <Alert tone="success" title="Đặt phòng thành công">
            Mã đặt phòng: {booking.code}
          </Alert>
        )}
        <RefundNotice booking={booking} payment={payment} />
        <div className="flex flex-wrap gap-3">
          <LinkButton href={`/account/bookings/${booking.id}`} variant={cancelled ? "secondary" : "primary"}>
            Xem chi tiết đặt phòng
          </LinkButton>
          {cancelled ? <LinkButton href="/search">Tìm phòng khác</LinkButton> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <HoldTimer remaining={remaining} until={booking.expiresAt} />
      <div className="card flex flex-col gap-5 p-5 sm:p-7">
        <div>
          <p className="text-sm text-muted">Mã đặt phòng</p>
          <p className="text-xl font-semibold tabular-nums">{booking.code}</p>
        </div>

        <PaymentSection booking={booking} payment={payment} disabled={holdState !== "holding"} />

        <div className="flex flex-col gap-3 sm:flex-row">
          <LinkButton href={`/account/bookings/${booking.id}`} variant="secondary">
            Xem chi tiết đặt phòng
          </LinkButton>
          <Button variant="ghost" onClick={() => setCancelling(true)} disabled={holdState !== "holding"}>
            Hủy giữ chỗ
          </Button>
        </div>
      </div>

      {cancelling && holdState === "holding" ? (
        <CancelBookingDialog booking={booking} onClose={() => setCancelling(false)} />
      ) : null}

      {holdState === "expired" ? (
        <Dialog title="Thời gian giữ chỗ đã hết" dismissible={false} onClose={() => undefined}>
          <p className="mb-5">
            Phòng có thể đã được đặt bởi người khác.{" "}
            {isUnpaid(payment)
              ? "Bạn chưa bị trừ tiền."
              : "Nếu bạn đã trả tiền mà không giữ được phòng, tiền sẽ được hoàn lại 100%."}
          </p>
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

function Confirming({ paid, onRetry }: { paid: boolean; onRetry: () => void }) {
  return (
    <div className="card flex flex-col gap-4 p-5 sm:p-7">
      <div role="status" className="flex items-center gap-3">
        <Spinner />
        <h2 className="display text-2xl">Đang xác nhận thanh toán</h2>
      </div>
      <p>
        {paid
          ? "Đã nhận được tiền, đang xác nhận phòng cho bạn."
          : "Đang chờ kết quả từ cổng thanh toán, thường mất vài giây. Trang này tự cập nhật."}
      </p>
      {paid ? null : (
        <Button variant="secondary" className="w-fit" onClick={onRetry}>
          Tôi chưa trả tiền, thanh toán lại
        </Button>
      )}
    </div>
  );
}

function PaymentSection({ booking, payment, disabled }: { booking: Booking; payment: PaymentInfo; disabled: boolean }) {
  const last = payment?.lastAttempt;
  return (
    <section aria-labelledby="thanh-toan" className="flex flex-col gap-3">
      <h2 id="thanh-toan" className="display text-2xl">
        Thanh toán
      </h2>
      {booking.confirmationMode === "MANUAL" ? (
        <Alert tone="warning" title="Chưa thanh toán được cho chỗ nghỉ này">
          Chỗ nghỉ này tự xác nhận từng đặt phòng, hệ thống chưa hỗ trợ thanh toán cho trường hợp đó. Bạn chưa bị trừ
          tiền.
        </Alert>
      ) : (
        <>
          {last?.status === "FAILED" ? (
            <Alert tone="error" title="Thanh toán chưa thành công">
              {last.failureReason ?? "Cổng thanh toán từ chối giao dịch"}. Bạn chưa bị trừ tiền.
            </Alert>
          ) : null}
          {last?.status === "PENDING" ? (
            <Alert tone="warning" title="Lần thanh toán trước chưa có kết quả">
              Chỉ thanh toán lại nếu bạn chưa trả tiền. Nếu lỡ trả hai lần, lần thừa được hoàn lại.
            </Alert>
          ) : null}
          <p>Bạn sẽ được chuyển sang cổng thanh toán giả lập, không thu tiền thật.</p>
          <PayButton booking={booking} label={last ? "Thanh toán lại" : "Thanh toán"} disabled={disabled} />
        </>
      )}
    </section>
  );
}
