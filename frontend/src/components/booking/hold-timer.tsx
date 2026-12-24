import clsx from "clsx";
import { Clock } from "lucide-react";
import { formatCountdown } from "./use-countdown";

const WARNING_SECONDS = 3 * 60;

export function HoldTimer({ remaining }: { remaining: number | null }) {
  const urgent = remaining !== null && remaining < WARNING_SECONDS;
  return (
    <div
      className={clsx(
        "flex items-center gap-3 rounded-lg border p-4 font-semibold",
        urgent ? "border-amber-400 bg-amber-50 text-amber-900" : "border-brand-100 bg-brand-50 text-brand-800",
      )}
    >
      <Clock aria-hidden className="size-5 shrink-0" />
      <p>
        Giữ chỗ còn{" "}
        <span role="timer" className="text-lg tabular-nums">
          {remaining === null ? "--:--" : formatCountdown(remaining)}
        </span>
      </p>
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
