"use client";

import { createContext, use } from "react";
import type { SessionUser } from "@/server/session-store";

/** Phần session được phép xuống trình duyệt. Không bao giờ có token của Keycloak. */
export type ClientSession = { user: SessionUser; csrfToken: string };

export const SessionContext = createContext<ClientSession | null>(null);

export function useClientSession(): ClientSession | null {
  return use(SessionContext);
}
