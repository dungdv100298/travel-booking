import clsx from "clsx";
import { useId, type ComponentProps, type ReactNode } from "react";

export const controlClass =
  "w-full min-h-12 rounded-control border border-control bg-surface px-4 py-2 text-base text-ink placeholder:text-muted aria-invalid:border-red-700 disabled:bg-line disabled:text-muted";

type FieldChrome = {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
};

function useFieldIds(error?: string, hint?: ReactNode) {
  const id = useId();
  const describedBy =
    [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return { id, describedBy };
}

function Chrome({ id, label, hint, error, required, children }: FieldChrome & { id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[0.9375rem] font-medium">
        {label}
        {required ? <span className="text-red-700"> *</span> : null}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-sm font-medium text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({ label, hint, error, required, className, ...props }: FieldChrome & ComponentProps<"input">) {
  const { id, describedBy } = useFieldIds(error, hint);
  return (
    <Chrome {...{ id, label, hint, error, required }}>
      <input
        id={id}
        className={clsx(controlClass, className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        aria-required={required || undefined}
        {...props}
      />
    </Chrome>
  );
}

export function TextArea({ label, hint, error, required, className, ...props }: FieldChrome & ComponentProps<"textarea">) {
  const { id, describedBy } = useFieldIds(error, hint);
  return (
    <Chrome {...{ id, label, hint, error, required }}>
      <textarea
        id={id}
        className={clsx(controlClass, "min-h-28", className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        aria-required={required || undefined}
        {...props}
      />
    </Chrome>
  );
}

export function SelectField({ label, hint, error, required, className, ...props }: FieldChrome & ComponentProps<"select">) {
  const { id, describedBy } = useFieldIds(error, hint);
  return (
    <Chrome {...{ id, label, hint, error, required }}>
      <select
        id={id}
        className={clsx(controlClass, "select-arrow pr-10", className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        aria-required={required || undefined}
        {...props}
      />
    </Chrome>
  );
}

export function Checkbox({ label, className, ...props }: { label: ReactNode } & ComponentProps<"input">) {
  return (
    <label className={clsx("flex min-h-11 items-center gap-3 text-[0.9375rem]", className)}>
      <input type="checkbox" className="size-5 shrink-0 accent-brand-600" {...props} />
      <span>{label}</span>
    </label>
  );
}
