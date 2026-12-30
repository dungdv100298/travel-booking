import type { NextConfig } from "next";

/** Host ảnh được phép, cố định lúc build. Không phải secret nên nhúng được vào bundle. */
const imageHosts = (process.env.IMAGE_HOSTS || "picsum.photos,fastly.picsum.photos")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Trình duyệt bỏ qua HSTS trên HTTP nên đặt sẵn cho mọi môi trường là an toàn.
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  // src/server/policies.ts đọc các file này lúc chạy.
  outputFileTracingIncludes: {
    "/policies": ["./content/policies/*.md"],
    "/supplier/policies": ["./content/policies/*.md"],
  },
  // Mọi trang render theo request vì CSP dùng nonce (src/app/layout.tsx), nên không cảnh báo "instant" lúc dev.
  experimental: { instantInsights: { validationLevel: "manual-warning" } },
  env: { IMAGE_HOSTS: imageHosts.join(",") },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: imageHosts.map((hostname) => ({ protocol: "https" as const, hostname })),
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
