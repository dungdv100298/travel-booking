"use client";

import { CalendarDays } from "lucide-react";
import { useId, useState } from "react";
import { DayPicker, type DateRange } from "react-day-picker";
import { vi } from "react-day-picker/locale";
import "react-day-picker/style.css";
import { formatDate, isoToLocalDate, localDateToIso, nightsBetween } from "@/lib/dates";
import { Button } from "./button";
import { Dialog } from "./dialog";

export type IsoRange = { from: string | null; to: string | null };

type DateRangeFieldProps = {
  fromLabel: string;
  toLabel: string;
  value: IsoRange;
  onChange: (value: IsoRange) => void;
  /** Ngày sớm nhất chọn được, "YYYY-MM-DD". */
  min: string;
  error?: string;
  /** `nights`: ngày cuối là ngày trả phòng. `days`: tính cả ngày cuối, chọn được một ngày. */
  mode?: "nights" | "days";
};

/** Lịch chọn khoảng ngày, luôn hiển thị dd/mm/yyyy bất kể ngôn ngữ của trình duyệt. */
export function DateRangeField({
  fromLabel,
  toLabel,
  value,
  onChange,
  min,
  error,
  mode = "nights",
}: DateRangeFieldProps) {
  const [open, setOpen] = useState(false);
  const errorId = useId();

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-describedby={error ? errorId : undefined}
        className="grid min-h-11 w-full grid-cols-2 divide-x divide-line rounded-lg border border-control bg-white text-left"
      >
        <DateCell label={fromLabel} value={value.from} />
        <DateCell label={toLabel} value={value.to} />
      </button>
      {error ? (
        <p id={errorId} className="text-sm font-medium text-red-700">
          {error}
        </p>
      ) : null}
      {open ? (
        <RangeDialog
          title={`${fromLabel} và ${toLabel.toLowerCase()}`}
          initial={value}
          min={min}
          mode={mode}
          onClose={() => setOpen(false)}
          onApply={(next) => {
            onChange(next);
            setOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function DateCell({ label, value }: { label: string; value: string | null }) {
  return (
    <span className="flex items-center gap-2 px-3 py-2">
      <CalendarDays aria-hidden className="hidden size-5 shrink-0 text-muted min-[420px]:block" />
      <span className="flex flex-col">
        <span className="text-sm text-muted">{label}</span>
        <span className="font-medium tabular-nums">{value ? formatDate(value) : "Chọn ngày"}</span>
      </span>
    </span>
  );
}

type RangeDialogProps = {
  title: string;
  initial: IsoRange;
  min: string;
  mode: "nights" | "days";
  onClose: () => void;
  onApply: (value: IsoRange) => void;
};

function RangeDialog({ title, initial, min, mode, onClose, onApply }: RangeDialogProps) {
  const [range, setRange] = useState<DateRange | undefined>(() =>
    initial.from
      ? { from: isoToLocalDate(initial.from), to: initial.to ? isoToLocalDate(initial.to) : undefined }
      : undefined,
  );
  const from = range?.from ? localDateToIso(range.from) : null;
  const to = range?.to ? localDateToIso(range.to) : null;
  const complete = from !== null && to !== null && (mode === "days" || to > from);

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="flex flex-col items-center gap-4">
        <DayPicker
          mode="range"
          locale={vi}
          selected={range}
          onSelect={setRange}
          min={mode === "nights" ? 1 : 0}
          disabled={{ before: isoToLocalDate(min) }}
          startMonth={isoToLocalDate(min)}
          defaultMonth={range?.from ?? isoToLocalDate(min)}
          resetOnSelect
        />
        <p aria-live="polite" className="text-center text-[0.9375rem]">
          {complete
            ? `${formatDate(from)} – ${formatDate(to)} · ${
                mode === "nights" ? `${nightsBetween(from, to)} đêm` : `${nightsBetween(from, to) + 1} ngày`
              }`
            : from
              ? "Chọn ngày kết thúc"
              : "Chọn ngày bắt đầu"}
        </p>
        <Button className="w-full" disabled={!complete} onClick={() => onApply({ from, to })}>
          Chọn ngày này
        </Button>
      </div>
    </Dialog>
  );
}
