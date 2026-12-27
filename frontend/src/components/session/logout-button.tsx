"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useClientSession } from "./session-context";

export function LogoutButton({ variant = "ghost", className }: { variant?: "ghost" | "inverse"; className?: string }) {
  const session = useClientSession();
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
  if (!session) return null;

  async function logout(csrfToken: string) {
    setState("pending");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", headers: { "x-csrf-token": csrfToken } });
      if (!response.ok) throw new Error(String(response.status));
      const { redirectTo } = (await response.json()) as { redirectTo: string };
      window.location.assign(redirectTo);
    } catch {
      setState("failed");
    }
  }

  return (
    <Button
      variant={variant}
      className={className}
      pending={state === "pending"}
      pendingLabel="Đang đăng xuất…"
      onClick={() => logout(session.csrfToken)}
    >
      <LogOut aria-hidden className="size-4" />
      {state === "failed" ? "Chưa đăng xuất được, thử lại" : "Đăng xuất"}
    </Button>
  );
}
