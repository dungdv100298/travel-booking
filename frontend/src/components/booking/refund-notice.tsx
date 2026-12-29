import { Alert } from "@/components/ui/feedback";
import type { Booking } from "@/lib/api/types";
import { formatMoney } from "@/lib/money";
import { isPaid, type PaymentInfo } from "./use-payment";

/** Khoản hoàn của một booking: trả thừa, hoặc tiền về khi booking đã hủy. */
export function RefundNotice({ booking, payment }: { booking: Booking; payment: PaymentInfo }) {
  if (!isPaid(payment)) return null;
  const duplicates = payment.refunds.filter((refund) => refund.reason === "DUPLICATE_PAYMENT");
  const cancelled = booking.status === "CANCELLED" || booking.status === "REFUNDED";
  const refunded = payment.status === "REFUNDED";

  return (
    <>
      {cancelled ? (
        <Alert
          tone={refunded ? "success" : "warning"}
          title={`${refunded ? "Đã hoàn" : "Đang hoàn"} ${formatMoney(payment.amount)}`}
        >
          Tiền của bạn tới khi đặt phòng đã hủy nên được hoàn lại 100%.
        </Alert>
      ) : null}
      {duplicates.map((refund) => (
        <Alert
          key={refund.createdAt}
          tone={refund.status === "SUCCEEDED" ? "success" : "warning"}
          title={`${refund.status === "SUCCEEDED" ? "Đã hoàn" : "Đang hoàn"} ${formatMoney(refund.amount)}`}
        >
          Bạn đã trả tiền hai lần cho đặt phòng này nên lần trả thừa được hoàn lại.
        </Alert>
      ))}
    </>
  );
}
