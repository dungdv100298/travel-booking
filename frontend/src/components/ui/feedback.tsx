import clsx from "clsx";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

const tones = {
  info: { box: "bg-brand-50", icon: Info, color: "text-brand-700" },
  success: { box: "bg-green-100", icon: CircleCheck, color: "text-green-800" },
  warning: { box: "bg-sun-100", icon: TriangleAlert, color: "text-amber-800" },
  error: { box: "bg-red-100", icon: CircleAlert, color: "text-red-700" },
} as const;

type AlertProps = {
  tone?: keyof typeof tones;
  title?: string;
  children?: ReactNode;
  className?: string;
};

export function Alert({ tone = "info", title, children, className }: AlertProps) {
  const { box, icon: Icon, color } = tones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={clsx("flex gap-3 rounded-2xl p-4 text-[0.9375rem]", box, className)}
    >
      <Icon aria-hidden className={clsx("mt-0.5 size-5 shrink-0", color)} />
      <div className="flex min-w-0 flex-col gap-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children}
      </div>
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center card gap-3 px-6 py-14 text-center">
      <p className="display text-2xl">{title}</p>
      {children ? <div className="max-w-md text-balance text-muted">{children}</div> : null}
      {action ? <div className="mt-2 flex flex-wrap justify-center gap-3">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={clsx("animate-pulse rounded-card bg-brand-100/60", className)} />;
}

/** Bọc khung chờ để trình đọc màn hình biết đang tải. */
export function Loading({ label = "Đang tải…", children }: { label?: string; children: ReactNode }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

const badgeTones = {
  neutral: "bg-line text-ink",
  brand: "bg-brand-600 text-white",
  success: "bg-green-100 text-green-900",
  warning: "bg-sun-100 text-amber-900",
  danger: "bg-red-100 text-red-900",
} as const;

export type BadgeTone = keyof typeof badgeTones;

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={clsx(
        "inline-flex w-fit items-center rounded-full px-3 py-1 text-sm font-semibold whitespace-nowrap",
        badgeTones[tone],
      )}
    >
      {children}
    </span>
  );
}
