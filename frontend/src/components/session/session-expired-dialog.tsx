"use client";

import { Dialog } from "@/components/ui/dialog";
import { loginHref } from "./login-link";

/** Hỏi thay vì tự chuyển trang, để người dùng không mất nội dung đang nhập dở. */
export function SessionExpiredDialog({ onClose }: { onClose: () => void }) {
  const returnTo = `${window.location.pathname}${window.location.search}`;
  return (
    <Dialog title="Phiên đăng nhập đã hết" onClose={onClose}>
      <p className="mb-5 text-muted">
        Bạn đã không hoạt động một thời gian hoặc đã đăng xuất ở nơi khác. Đăng nhập lại để tiếp tục.
      </p>
      <a
        href={loginHref(returnTo)}
        className="flex min-h-11 items-center justify-center rounded-lg bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700"
      >
        Đăng nhập lại
      </a>
    </Dialog>
  );
}
