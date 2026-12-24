import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Providers } from "@/components/session/providers";
import { getSessionOrGuest } from "@/server/session";
import "./globals.css";

const beVietnam = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "TravelBook: đặt phòng khách sạn, homestay tại Việt Nam", template: "%s | TravelBook" },
  description: "Tìm và giữ chỗ khách sạn, homestay, villa, resort, căn hộ trên khắp Việt Nam.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1a56db" };

/**
 * CSP dùng nonce nên HTML phải render theo từng request; shell tĩnh không gắn được nonce.
 * Dữ liệu công khai vẫn được cache theo tag bằng "use cache" (src/server/catalog.ts).
 */
export const instant = false;

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  const session = await getSessionOrGuest();

  return (
    <html lang="vi" className={beVietnam.variable}>
      <body className="flex min-h-dvh flex-col">
        <a
          href="#noi-dung"
          className="sr-only z-50 rounded-lg bg-white px-4 py-3 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Tới nội dung chính
        </a>
        <Providers session={session ? { user: session.user, csrfToken: session.csrfToken } : null}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
