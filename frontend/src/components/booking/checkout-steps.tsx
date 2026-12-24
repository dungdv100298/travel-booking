import clsx from "clsx";

const steps = ["Thông tin", "Thanh toán", "Xác nhận"];

export function CheckoutSteps({ current }: { current: 0 | 1 | 2 }) {
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Các bước đặt phòng">
      {steps.map((label, index) => (
        <li
          key={label}
          aria-current={index === current ? "step" : undefined}
          className={clsx(
            "border-t-4 pt-2 text-sm font-semibold",
            index <= current ? "border-brand-600 text-brand-800" : "border-line text-muted",
          )}
        >
          {label}
          {index < current ? <span className="sr-only"> (đã xong)</span> : null}
        </li>
      ))}
    </ol>
  );
}
