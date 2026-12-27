import clsx from "clsx";
import { Check } from "lucide-react";

const steps = ["Thông tin", "Thanh toán", "Xác nhận"];

export function CheckoutSteps({ current }: { current: 0 | 1 | 2 }) {
  return (
    <ol className="flex items-center justify-between gap-2 sm:justify-start sm:gap-7" aria-label="Các bước đặt phòng">
      {steps.map((label, index) => (
        <li
          key={label}
          aria-current={index === current ? "step" : undefined}
          className={clsx(
            "flex items-center text-[0.8125rem] font-medium whitespace-nowrap sm:text-base",
            index > current && "text-muted",
          )}
        >
          <span className="flex items-center gap-1.5 sm:gap-2">
            <span
              aria-hidden
              className={clsx(
                "flex size-6 shrink-0 items-center justify-center rounded-full sm:size-8 sm:text-sm",
                index <= current ? "bg-brand-600 text-white" : "bg-line",
              )}
            >
              {index < current ? <Check className="size-4" strokeWidth={3} /> : index + 1}
            </span>
            {label}
          </span>
          {index < current ? <span className="sr-only"> (đã xong)</span> : null}
        </li>
      ))}
    </ol>
  );
}
