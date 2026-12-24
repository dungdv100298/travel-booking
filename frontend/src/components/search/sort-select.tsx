"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { controlClass } from "@/components/ui/field";

type Option = { value: string; label: string; href: string };

export function SortSelect({ value, options }: { value: string; options: Option[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <label className="flex items-center gap-2 text-[0.9375rem]">
      <span className="shrink-0">Sắp xếp</span>
      <select
        value={value}
        aria-busy={pending}
        className={controlClass}
        onChange={(event) => {
          const option = options.find((item) => item.value === event.target.value);
          if (option) startTransition(() => router.push(option.href, { scroll: false }));
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
