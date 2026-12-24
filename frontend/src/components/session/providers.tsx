"use client";

import { QueryCache, QueryClient, QueryClientProvider, MutationCache } from "@tanstack/react-query";
import { createContext, use, useMemo, useState, type ReactNode } from "react";
import { createBrowserApi, type ApiClient } from "@/lib/api/browser";
import { ApiError } from "@/lib/api/error";
import { SessionContext, type ClientSession } from "./session-context";
import { SessionExpiredDialog } from "./session-expired-dialog";

const ApiContext = createContext<ApiClient | null>(null);

export function useApi(): ApiClient {
  const api = use(ApiContext);
  if (!api) throw new Error("useApi chỉ dùng được bên trong Providers");
  return api;
}

function shouldRetry(failureCount: number, error: Error): boolean {
  // Lỗi 4xx gửi lại cũng vậy; chỉ thử lại khi mất mạng hoặc server lỗi.
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 2;
}

export function Providers({ session, children }: { session: ClientSession | null; children: ReactNode }) {
  const [sessionExpired, setSessionExpired] = useState(false);

  const [queryClient] = useState(() => {
    const onError = (error: Error) => {
      if (error instanceof ApiError && error.status === 401) setSessionExpired(true);
    };
    return new QueryClient({
      queryCache: new QueryCache({ onError }),
      mutationCache: new MutationCache({ onError }),
      defaultOptions: {
        queries: { retry: shouldRetry, staleTime: 10_000 },
        // Không tự gửi lại thao tác ghi; người dùng chủ động bấm gửi lại.
        mutations: { retry: false },
      },
    });
  });

  const csrfToken = session?.csrfToken ?? null;
  const api = useMemo(() => createBrowserApi(csrfToken), [csrfToken]);

  return (
    <SessionContext value={session}>
      <ApiContext value={api}>
        <QueryClientProvider client={queryClient}>
          {children}
          {sessionExpired ? <SessionExpiredDialog onClose={() => setSessionExpired(false)} /> : null}
        </QueryClientProvider>
      </ApiContext>
    </SessionContext>
  );
}
