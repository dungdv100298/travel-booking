import clsx from "clsx";
import { formatDateTime } from "@/lib/dates";
import { formatCountdown } from "./use-countdown";

const WARNING_SECONDS = 3 * 60;

export function HoldTimer({ remaining, until }: { remaining: number | null; until: string | null }) {
  const urgent = remaining !== null && remaining < WARNING_SECONDS;
  return (
    <div
      className={clsx(
        "flex items-center justify-between gap-4 rounded-card px-5 py-4 text-white sm:px-7 sm:py-5",
        urgent ? "bg-red-700" : "bg-brand-600",
      )}
    >
      <div>
        <p className="font-semibold sm:text-lg">Phòng đang được giữ cho bạn</p>
        {until ? <p className="text-sm">Tới {formatDateTime(until)}, sau đó tự động nhả</p> : null}
      </div>
      <span role="timer" aria-label="Thời gian giữ chỗ còn lại" className="text-4xl font-semibold tabular-nums sm:text-5xl">
        {remaining === null ? "--:--" : formatCountdown(remaining)}
      </span>
      {/* Chỉ đọc ở vài mốc, không đọc từng giây. */}
      <p aria-live="polite" className="sr-only">
        {remaining === null || remaining === 0
          ? ""
          : remaining <= 60
            ? "Còn dưới 1 phút giữ chỗ"
            : urgent
              ? "Còn dưới 3 phút giữ chỗ"
              : ""}
      </p>
    </div>
  );
}
