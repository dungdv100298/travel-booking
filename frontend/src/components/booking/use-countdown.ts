"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Số giây còn lại tới `expiresAt`, tính lại từ đồng hồ mỗi lần nên không trôi khi tab bị ngủ.
 * `clockOffsetMs` = giờ server trừ giờ máy khách. Trả null khi chưa biết giờ server.
 */
export function useCountdown(expiresAt: string | null, clockOffsetMs: number | null): number | null {
  const subscribe = useCallback((notify: () => void) => {
    const timer = setInterval(notify, 250);
    document.addEventListener("visibilitychange", notify);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", notify);
    };
  }, []);

  return useSyncExternalStore(
    subscribe,
    () => {
      if (!expiresAt || clockOffsetMs === null) return null;
      const remaining = Date.parse(expiresAt) - (Date.now() + clockOffsetMs);
      return Math.max(0, Math.ceil(remaining / 1000));
    },
    () => null,
  );
}

export function formatCountdown(seconds: number): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}
