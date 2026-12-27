"use client";

import { LayoutGrid, Search, type LucideIcon } from "lucide-react";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { typeIcons } from "@/components/property/type-icons";
import { Button } from "@/components/ui/button";
import { DateRangeField, type IsoRange } from "@/components/ui/date-range-field";
import type { PropertyType } from "@/lib/api/types";
import { propertyTypeLabels } from "@/lib/labels";
import { searchHref } from "@/lib/search-params";
import type { ParsedStay } from "@/lib/stay";
import { DestinationCombobox, type Destination } from "./destination-combobox";
import { GuestsField } from "./guests-field";

type SearchBoxProps = {
  initialDestination?: Destination;
  initialStay: ParsedStay;
  today: string;
  /** Hàng chọn loại hình, chỉ có ở trang chủ. */
  withTypes?: boolean;
};

const typeOptions: { value: PropertyType | ""; label: string; icon: LucideIcon }[] = [
  { value: "", label: "Tất cả", icon: LayoutGrid },
  ...(Object.entries(propertyTypeLabels) as [PropertyType, string][]).map(([value, label]) => ({
    value,
    label,
    icon: typeIcons[value],
  })),
];

export function SearchBox({ initialDestination, initialStay, today, withTypes = false }: SearchBoxProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [destination, setDestination] = useState<Destination>(initialDestination ?? { text: "", city: "" });
  const [range, setRange] = useState<IsoRange>({
    from: initialStay.dates?.checkIn ?? null,
    to: initialStay.dates?.checkOut ?? null,
  });
  const [occupancy, setOccupancy] = useState(initialStay.occupancy);
  const [type, setType] = useState<PropertyType | "">("");
  const [error, setError] = useState<string>();

  function submit(event: FormEvent) {
    event.preventDefault();
    // Đã chọn loại hình thì xem được trên cả nước.
    if (!destination.city && !type) {
      setError("Nhập thành phố bạn muốn đến.");
      return;
    }
    setError(undefined);
    const dates = range.from && range.to ? { checkIn: range.from, checkOut: range.to } : null;
    const href = searchHref(
      { city: destination.city, type: type ? [type] : [] },
      { occupancy, dates, datesError: null },
    );
    startTransition(() => router.push(href));
  }

  return (
    <form
      role="search"
      onSubmit={submit}
      className={clsx(
        "card flex flex-col gap-4 p-3 text-ink [--focus-ring:var(--color-brand-600)]",
        withTypes && "shadow-float sm:p-5",
      )}
    >
      {withTypes ? (
        <fieldset className="min-w-0">
          <legend className="sr-only">Loại hình</legend>
          <div className="flex gap-1.5 overflow-x-auto">
            {typeOptions.map(({ value, label, icon: Icon }) => (
              <label
                key={value}
                className="relative flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-[0.9375rem] font-medium text-muted hover:text-ink has-checked:bg-brand-50 has-checked:text-brand-700 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-brand-600"
              >
                <input
                  type="radio"
                  name="loai-hinh"
                  className="sr-only"
                  checked={type === value}
                  onChange={() => setType(value)}
                />
                <Icon aria-hidden className="size-5" strokeWidth={1.75} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="grid gap-2.5 lg:grid-cols-[1.35fr_2fr_1.15fr_auto]">
        <DestinationCombobox value={destination} onChange={setDestination} error={error} />
        <DateRangeField fromLabel="Nhận phòng" toLabel="Trả phòng" value={range} onChange={setRange} min={today} />
        <GuestsField value={occupancy} onChange={setOccupancy} />
        <Button type="submit" pending={pending} pendingLabel="Đang tìm…" className="min-h-15.5 px-7 text-base">
          <Search aria-hidden className="size-5" />
          Tìm kiếm
        </Button>
      </div>
    </form>
  );
}
