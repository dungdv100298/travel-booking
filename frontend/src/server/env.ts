import "server-only";
import { z } from "zod";

const schema = z.object({
  APP_ORIGIN: z.url(),
  GATEWAY_URL: z.url(),
  /** URL công khai của realm: trình duyệt dùng, và là giá trị `iss` phải khớp. */
  KEYCLOAK_ISSUER: z.url(),
  /** Khi chạy trong Docker, server gọi Keycloak qua địa chỉ nội bộ này. */
  KEYCLOAK_INTERNAL_ORIGIN: z.url().optional(),
  KEYCLOAK_CLIENT_ID: z.string().min(1),
  KEYCLOAK_CLIENT_SECRET: z.string().min(1),
  SESSION_REDIS_URL: z.string().min(1),
  REVALIDATE_SECRET: z.string().min(16).optional(),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Đọc biến môi trường lúc chạy, để `next build` không đòi secret. */
export function env(): Env {
  if (cached) return cached;
  // Compose truyền biến chưa đặt thành chuỗi rỗng.
  const source = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== ""));
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Thiếu hoặc sai biến môi trường: ${names}. Xem .env.example.`);
  }
  cached = parsed.data;
  return cached;
}

/** Cookie `Secure` khi ứng dụng chạy trên HTTPS; `http://localhost` thì không đặt được. */
export function isSecureOrigin(): boolean {
  return new URL(env().APP_ORIGIN).protocol === "https:";
}
