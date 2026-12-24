import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { env } from "@/server/env";
import { problem } from "@/server/problem";
import { safeEqual } from "@/server/session-store";

const bodySchema = z.object({
  tags: z.array(z.string().regex(/^(property:[\w-]{1,64}|properties|cities|amenities)$/)).min(1).max(50),
});

/** Backend gọi khi nhận PropertyUpdated / RoomTypeUpdated từ Kafka. */
export async function POST(request: NextRequest) {
  const secret = env().REVALIDATE_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!secret || !safeEqual(given, secret)) {
    return problem(401, "UNAUTHENTICATED", "Thiếu hoặc sai mã bí mật.");
  }
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return problem(400, "VALIDATION_FAILED", "Danh sách tag không hợp lệ.");

  for (const tag of body.data.tags) revalidateTag(tag, { expire: 0 });
  return new Response(null, { status: 204 });
}
