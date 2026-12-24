"use client";

import { usePathname } from "next/navigation";
import { loginHref } from "@/components/session/login-link";
import { ApiError, errorMessage } from "@/lib/api/error";
import { Button } from "./button";
import { EmptyState } from "./feedback";

function titleOf(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Cần đăng nhập lại";
    if (error.status === 403) return "Bạn không có quyền xem nội dung này";
    if (error.status === 404) return "Không tìm thấy";
  }
  return "Chưa tải được dữ liệu";
}

/** Lỗi khi tải dữ liệu ở client, phân biệt hết phiên, không có quyền và lỗi hệ thống. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const pathname = usePathname();
  const status = error instanceof ApiError ? error.status : null;
  const canRetry = onRetry && status !== 401 && status !== 403 && status !== 404;
  return (
    <div role="alert">
      <EmptyState
        title={titleOf(error)}
        action={
          status === 401 ? (
            <a
              href={loginHref(pathname)}
              className="inline-flex min-h-11 items-center rounded-lg bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700"
            >
              Đăng nhập lại
            </a>
          ) : canRetry ? (
            <Button onClick={onRetry}>Thử lại</Button>
          ) : null
        }
      >
        {errorMessage(error)}
      </EmptyState>
    </div>
  );
}
