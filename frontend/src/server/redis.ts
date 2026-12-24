import "server-only";
import Redis from "ioredis";
import { env } from "./env";

const globalForRedis = globalThis as unknown as { sessionRedis?: Redis };

/** Redis riêng cho session. Giữ một kết nối duy nhất, kể cả khi HMR nạp lại module. */
export function sessionRedis(): Redis {
  if (!globalForRedis.sessionRedis) {
    const client = new Redis(env().SESSION_REDIS_URL, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      commandTimeout: 2000,
    });
    client.on("error", (error: Error) => {
      console.error(JSON.stringify({ level: "error", msg: "session redis", error: error.message }));
    });
    globalForRedis.sessionRedis = client;
  }
  return globalForRedis.sessionRedis;
}
