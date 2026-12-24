import { connection } from "next/server";

/** Chỉ báo tiến trình còn sống; không phụ thuộc backend để không khởi động lại dây chuyền. */
export async function GET() {
  await connection();
  return Response.json({ status: "ok" }, { headers: { "cache-control": "no-store" } });
}
