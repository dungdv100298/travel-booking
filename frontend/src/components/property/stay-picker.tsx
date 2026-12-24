"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { GuestsField } from "@/components/search/guests-field";
import { Button } from "@/components/ui/button";
import { DateRangeField, type IsoRange } from "@/components/ui/date-range-field";
import { stayParams, type ParsedStay } from "@/lib/stay";

/** Ngày và số khách nằm trên URL; đổi URL thì server tính lại giá và phòng còn. */
export function StayPicker({ slug, stay, today }: { slug: string; stay: ParsedStay; today: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [range, setRange] = useState<IsoRange>({
    from: stay.dates?.checkIn ?? null,
    to: stay.dates?.checkOut ?? null,
  });
  const [occupancy, setOccupancy] = useState(stay.occupancy);
  const [error, setError] = useState<string>();

  function check() {
    if (!range.from || !range.to) {
      setError("Chọn ngày nhận và trả phòng trước.");
      return;
    }
    setError(undefined);
    const params = stayParams(occupancy, { checkIn: range.from, checkOut: range.to });
    startTransition(() => router.push(`/property/${slug}?${params}#phong`));
  }

  return (
    <div className="flex flex-col gap-3">
      <DateRangeField
        fromLabel="Nhận phòng"
        toLabel="Trả phòng"
        value={range}
        onChange={setRange}
        min={today}
        error={error ?? stay.datesError ?? undefined}
      />
      <GuestsField value={occupancy} onChange={setOccupancy} />
      <Button onClick={check} pending={pending} pendingLabel="Đang kiểm tra…">
        Kiểm tra phòng trống
      </Button>
    </div>
  );
}
