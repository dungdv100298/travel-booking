"use client";

import { useEffect } from "react";

/** Rời khỏi router của Next bằng một lần tải trang thật, vì trang đăng nhập nằm ở origin khác. */
export function LoginRedirect({ href }: { href: string }) {
  useEffect(() => {
    window.location.replace(href);
  }, [href]);

  return (
    <main id="noi-dung" className="mx-auto w-full max-w-3xl px-4 py-16 text-center">
      <h1 className="text-xl font-bold">Đang chuyển tới trang đăng nhập…</h1>
      <a href={href} className="mt-4 inline-flex min-h-11 items-center font-semibold text-brand-700 underline">
        Mở trang đăng nhập
      </a>
    </main>
  );
}
