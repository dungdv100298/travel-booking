"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { useApi } from "@/components/session/providers";
import { unwrap } from "@/lib/api/error";

export type Destination = {
  /** Chữ hiện trong ô. */
  text: string;
  /** Giá trị gửi lên API: slug của gợi ý đã chọn, hoặc chính chữ người dùng gõ. */
  city: string;
};

const DEBOUNCE_MS = 200;

function useDebounced(value: string): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return debounced;
}

type Props = { value: Destination; onChange: (value: Destination) => void; error?: string };

/** Ô điểm đến theo mẫu combobox của WAI-ARIA: dùng được bằng phím mũi tên, Enter, Esc. */
export function DestinationCombobox({ value, onChange, error }: Props) {
  const api = useApi();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const query = useDebounced(value.text.trim());

  const { data: options = [], isError } = useQuery({
    queryKey: ["locations", query],
    // `signal` hủy request cũ, để kết quả cũ không đè lên kết quả mới.
    queryFn: ({ signal }) =>
      unwrap(api.GET("/api/v1/locations", { params: { query: { q: query || undefined, limit: 8 } }, signal })),
    enabled: open,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });

  const showList = open && options.length > 0;

  function choose(index: number) {
    const option = options[index];
    if (!option) return;
    onChange({ text: option.city, city: option.citySlug });
    setOpen(false);
    setActive(-1);
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="pointer-events-none absolute top-2 left-4 text-sm text-muted">
        Điểm đến
      </label>
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        placeholder="Bạn muốn đi đâu?"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${id}-${active}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="field-trigger min-h-15.5 w-full px-4 pt-6.5 pb-1.5 text-base font-semibold placeholder:font-normal placeholder:text-muted"
        value={value.text}
        onChange={(event) => {
          onChange({ text: event.target.value, city: event.target.value.trim() });
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            if (options.length === 0) return;
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((current) => (current + step + options.length) % options.length);
          } else if (event.key === "Enter" && showList && active >= 0) {
            event.preventDefault();
            choose(active);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      <ul
        id={`${id}-list`}
        role="listbox"
        aria-label="Gợi ý điểm đến"
        hidden={!showList}
        className="absolute inset-x-0 top-full z-20 mt-2 max-h-72 overflow-y-auto rounded-2xl bg-white py-2 shadow-float ring-1 ring-line"
      >
        {options.map((option, index) => (
          <li
            key={option.citySlug}
            id={`${id}-${index}`}
            role="option"
            aria-selected={index === active}
            className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 ${
              index === active ? "bg-brand-50" : "hover:bg-surface"
            }`}
            // mousedown xảy ra trước blur, nên danh sách chưa kịp đóng.
            onMouseDown={(event) => {
              event.preventDefault();
              choose(index);
            }}
          >
            <span className="font-semibold">{option.city}</span>
            <span className="text-sm text-muted">{option.propertyCount} chỗ nghỉ</span>
          </li>
        ))}
      </ul>
      {isError && open ? (
        <p role="status" className="mt-1 text-sm text-muted">
          Chưa tải được gợi ý. Bạn vẫn có thể gõ tên thành phố rồi tìm.
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="mt-1 px-1 text-sm font-medium text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
