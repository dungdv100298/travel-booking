import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "inverse";

const base =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-control px-5 py-2 text-[0.9375rem] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";

const variants: Record<Variant, string> = {
  primary: "bg-sun-400 text-ink hover:bg-sun-500",
  secondary: "bg-brand-50 text-brand-700 hover:bg-brand-100",
  danger: "bg-red-700 text-white hover:bg-red-800",
  ghost: "text-brand-700 hover:bg-brand-50",
  /** Trên nền xanh đậm. */
  inverse: "text-white hover:bg-white/15",
};

/** Cho thẻ <a> thường, khi đích là route handler hoặc cần tải lại cả trang. */
export function buttonClass(variant: Variant = "primary", className?: string): string {
  return clsx(base, variants[variant], className);
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: Variant;
  /** Khóa nút và báo đang gửi, để không gửi trùng. */
  pending?: boolean;
  pendingLabel?: string;
};

export function Button({
  variant = "primary",
  pending = false,
  pendingLabel = "Đang xử lý…",
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, className)}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    >
      {pending ? (
        <>
          <Spinner />
          {pendingLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function LinkButton({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; children: ReactNode }) {
  return <Link className={buttonClass(variant, className)} {...props} />;
}

export function Spinner() {
  return (
    <span
      aria-hidden
      className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent"
    />
  );
}
