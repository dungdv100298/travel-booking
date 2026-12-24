"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { DateRangeField, type IsoRange } from "@/components/ui/date-range-field";
import { searchHref } from "@/lib/search-params";
import type { ParsedStay } from "@/lib/stay";
import { DestinationCombobox, type Destination } from "./destination-combobox";
import { GuestsField } from "./guests-field";

type SearchBoxProps = {
  initialDestination?: Destination;
  initialStay: ParsedStay;
  today: string;
};

export function SearchBox({ initialDestination, initialStay, today }: SearchBoxProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [destination, setDestination] = useState<Destination>(initialDestination ?? { text: "", city: "" });
  const [range, setRange] = useState<IsoRange>({
    from: initialStay.dates?.checkIn ?? null,
    to: initialStay.dates?.checkOut ?? null,
  });
  const [occupancy, setOccupancy] = useState(initialStay.occupancy);
  const [error, setError] = useState<string>();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!destination.city) {
      setError("Nhập thành phố bạn muốn đến.");
      return;
    }
    setError(undefined);
    const dates = range.from && range.to ? { checkIn: range.from, checkOut: range.to } : null;
    const href = searchHref({ city: destination.city }, { occupancy, dates, datesError: null });
    startTransition(() => router.push(href));
  }

  return (
    <form
      role="search"
      onSubmit={submit}
      className="grid gap-3 rounded-xl bg-white p-4 text-ink shadow-lg lg:grid-cols-[1.3fr_1.4fr_1fr_auto]"
    >
      <DestinationCombobox value={destination} onChange={setDestination} error={error} />
      <DateRangeField fromLabel="Nhận phòng" toLabel="Trả phòng" value={range} onChange={setRange} min={today} />
      <GuestsField value={occupancy} onChange={setOccupancy} />
      <Button type="submit" pending={pending} pendingLabel="Đang tìm…" className="min-h-14 px-6">
        <Search aria-hidden className="size-5" />
        Tìm kiếm
      </Button>
    </form>
  );
}
