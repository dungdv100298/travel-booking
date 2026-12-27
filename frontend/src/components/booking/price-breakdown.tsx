import type { PriceBreakdown as Price } from "@/lib/api/types";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

/** Bảng giá theo mục 8.1 business rules. Mọi con số do server tính. */
export function PriceBreakdown({ price, rooms }: { price: Price; rooms: number }) {
  const nights = price.nightlyPrices.length;
  const uniform = price.nightlyPrices.every((night) => night.price === price.nightlyPrices[0]?.price);
  const roomsLabel = rooms > 1 ? ` × ${rooms} phòng` : "";

  return (
    <dl className="flex flex-col gap-2 text-[0.9375rem]">
      <Row
        label={uniform ? `${formatMoney(price.averageNightlyPrice)} × ${nights} đêm${roomsLabel}` : `Giá phòng, ${nights} đêm${roomsLabel}`}
        value={formatMoney(price.subtotal)}
      />
      {!uniform ? (
        <div>
          <dt className="sr-only">Giá từng đêm</dt>
          <dd>
            <details>
              <summary className="flex min-h-11 items-center font-medium text-brand-700">Xem giá từng đêm</summary>
              <ul className="flex flex-col gap-1 pb-1 text-muted">
                {price.nightlyPrices.map((night) => (
                  <li key={night.date} className="flex justify-between gap-3 tabular-nums">
                    <span>{formatDate(night.date)}</span>
                    <span>{formatMoney(night.price)}</span>
                  </li>
                ))}
              </ul>
            </details>
          </dd>
        </div>
      ) : null}
      <Row label="Thuế VAT (10%)" value={formatMoney(price.taxAmount)} />
      <Row label="Phí dịch vụ" value={formatMoney(price.serviceFee)} />
      {price.discountAmount > 0 ? <Row label="Giảm giá" value={`-${formatMoney(price.discountAmount)}`} /> : null}
      <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3 text-lg font-semibold">
        <dt>Tổng</dt>
        <dd className="text-2xl text-brand-600 tabular-nums">{formatMoney(price.totalAmount)}</dd>
      </div>
    </dl>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  );
}
