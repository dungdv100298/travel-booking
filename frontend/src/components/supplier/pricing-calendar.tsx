"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApi } from "@/components/session/providers";
import type { IsoRange } from "@/components/ui/date-range-field";
import { Button, LinkButton } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState, Loading, Skeleton } from "@/components/ui/feedback";
import { SelectField } from "@/components/ui/field";
import { isApiError, unwrap } from "@/lib/api/error";
import type { InventoryDay, ManagedProperty } from "@/lib/api/types";
import { addMonths, formatDateWithWeekday, mondayIndex, monthRange } from "@/lib/dates";
import { formatMoney, formatMoneyShort } from "@/lib/money";
import { InventoryForm } from "./inventory-form";

type Props = { property: ManagedProperty; initialRoomTypeId?: number; today: string };

export function PricingCalendar({ property, initialRoomTypeId, today }: Props) {
  const router = useRouter();
  const room = property.roomTypes.find((item) => item.id === initialRoomTypeId) ?? property.roomTypes[0];
  if (!room) {
    return (
      <EmptyState
        title="Chưa có loại phòng nào"
        action={<LinkButton href={`/supplier/properties/${property.id}/rooms`}>Thêm loại phòng</LinkButton>}
      >
        Lịch giá áp dụng cho từng loại phòng.
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-sm">
        <SelectField
          label="Loại phòng"
          className="bg-white!"
          value={room.id}
          onChange={(event) =>
            router.replace(`/supplier/properties/${property.id}/calendar?roomType=${event.target.value}`, { scroll: false })
          }
        >
          {property.roomTypes.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
      </div>
      <RoomCalendar key={room.id} roomTypeId={room.id} today={today} />
    </div>
  );
}

const SYNC_RETRIES = 6;

function RoomCalendar({ roomTypeId, today }: { roomTypeId: number; today: string }) {
  const api = useApi();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [range, setRange] = useState<IsoRange>({ from: null, to: null });
  const { first, last } = monthRange(month);

  const query = useQuery({
    queryKey: ["inventory", roomTypeId, month],
    queryFn: ({ signal }) =>
      unwrap(
        api.GET("/api/v1/supplier/room-types/{roomTypeId}/inventory", {
          params: { path: { roomTypeId }, query: { from: first, to: last } },
          signal,
        }),
      ),
    // Loại phòng mới tạo được đồng bộ sang booking-service qua event nên 1-2 giây đầu có thể 404.
    retry: (count, error) => isApiError(error, "NOT_FOUND") && count < SYNC_RETRIES,
    retryDelay: 1000,
    placeholderData: keepPreviousData,
  });

  /** Bấm lần một chọn ngày đầu, lần hai chọn ngày cuối, lần ba bắt đầu lại. */
  function pick(date: string) {
    setRange(({ from, to }) => (from && !to && date >= from ? { from, to: date } : { from: date, to: null }));
  }

  if (query.isPending) {
    return (
      <Loading label="Đang tải lịch giá…">
        <Skeleton className="h-96" />
      </Loading>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const inventory = query.data;
  const [year, monthNumber] = month.split("-");
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_21rem] lg:items-start">
      <section aria-labelledby="lich-thang" aria-busy={query.isPlaceholderData} className="card p-1.5 sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-2 p-1.5 sm:p-0">
          <Button
            variant="secondary"
            aria-label="Tháng trước"
            disabled={month <= today.slice(0, 7)}
            onClick={() => setMonth(addMonths(month, -1))}
          >
            <ChevronLeft aria-hidden className="size-5" />
          </Button>
          <h2 id="lich-thang" aria-live="polite" className="display text-xl">
            Tháng {monthNumber}/{year}
          </h2>
          <Button variant="secondary" aria-label="Tháng sau" onClick={() => setMonth(addMonths(month, 1))}>
            <ChevronRight aria-hidden className="size-5" />
          </Button>
        </div>
        <div aria-hidden className="grid grid-cols-7 text-center text-sm font-semibold text-muted">
          {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((label) => (
            <span key={label} className="py-2">
              {label}
            </span>
          ))}
        </div>
        <ul className={clsx("grid grid-cols-7 gap-1 sm:gap-1.5", query.isPlaceholderData && "opacity-50")}>
          {inventory.days.map((day, index) => (
            <li key={day.date} style={index === 0 ? { gridColumnStart: mondayIndex(day.date) + 1 } : undefined}>
              <DayCell
                day={day}
                basePrice={inventory.basePrice}
                past={day.date < today}
                selected={isSelected(day.date, range)}
                onPick={() => pick(day.date)}
              />
            </li>
          ))}
        </ul>
        <Legend />
      </section>
      <InventoryForm
        roomTypeId={roomTypeId}
        inventory={inventory}
        range={range}
        onRangeChange={setRange}
        today={today}
      />
    </div>
  );
}

function isSelected(date: string, { from, to }: IsoRange): boolean {
  if (!from) return false;
  return to ? date >= from && date <= to : date === from;
}

type DayCellProps = {
  day: InventoryDay;
  basePrice: number;
  past: boolean;
  selected: boolean;
  onPick: () => void;
};

function describe(day: InventoryDay): string {
  const date = formatDateWithWeekday(day.date);
  if (!day.open) return `${date}: chưa mở bán`;
  const reason = day.blockReason ? ` (${day.blockReason})` : "";
  const price = day.price === null ? "" : `${formatMoney(day.price)}, `;
  return `${date}: ${day.blocked ? `đã chặn${reason}, ` : ""}${price}còn ${day.available}/${day.total} phòng`;
}

function DayCell({ day, basePrice, past, selected, onPick }: DayCellProps) {
  const custom = day.open && day.price !== basePrice;
  const full = day.open && !day.blocked && day.available === 0;
  return (
    <button
      type="button"
      disabled={past}
      aria-pressed={selected}
      title={describe(day)}
      onClick={onPick}
      className={clsx(
        "flex h-17 w-full flex-col items-center justify-center rounded-xl border text-sm tabular-nums not-disabled:hover:border-brand-600 disabled:cursor-not-allowed disabled:opacity-45",
        selected ? "border-brand-600 ring-2 ring-brand-600" : "border-line",
        !day.open && "border-dashed text-muted",
        past && "border-transparent bg-surface",
        day.open && day.blocked && "bg-control/45 text-ink",
        full && "bg-red-100",
        custom && !day.blocked && !full && "bg-sun-100",
      )}
    >
      <span className="sr-only">{describe(day)}</span>
      <span aria-hidden className="font-semibold">
        {Number(day.date.slice(8))}
      </span>
      <span aria-hidden className="text-xs">
        {!day.open ? "–" : day.blocked ? "Chặn" : formatMoneyShort(day.price ?? 0)}
      </span>
      {day.open && !day.blocked ? (
        <span aria-hidden className="text-xs">
          {day.available}/{day.total}
        </span>
      ) : null}
    </button>
  );
}

function Legend() {
  const items = [
    ["border-line bg-white", "Giá gốc"],
    ["border-line bg-sun-100", "Giá tùy chỉnh"],
    ["border-line bg-red-100", "Hết phòng"],
    ["border-line bg-control/45", "Đã chặn"],
    ["border-dashed border-control bg-white", "Chưa mở bán"],
  ] as const;
  return (
    <ul aria-label="Chú thích" className="mt-3 flex flex-wrap gap-x-4 gap-y-2 p-1.5 text-sm sm:p-0">
      {items.map(([color, label]) => (
        <li key={label} className="flex items-center gap-2">
          <span aria-hidden className={clsx("size-4 rounded border", color)} />
          {label}
        </li>
      ))}
    </ul>
  );
}
