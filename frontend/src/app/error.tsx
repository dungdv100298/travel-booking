"use client";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main id="noi-dung" className="mx-auto w-full max-w-3xl px-4 py-16">
      <h1 className="sr-only">Có lỗi xảy ra</h1>
      <EmptyState title="Chưa tải được trang này" action={<Button onClick={retry}>Thử lại</Button>}>
        Hệ thống đang gặp trục trặc. Hãy thử lại sau ít phút.
        {error.digest ? <span className="mt-2 block text-sm">Mã lỗi: {error.digest}</span> : null}
      </EmptyState>
    </main>
  );
}
