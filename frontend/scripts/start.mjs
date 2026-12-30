// Chạy bản build standalone, giống trong Docker. `next start` không hỗ trợ output standalone.
import { cpSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const standalone = `${root}.next/standalone`;
if (!existsSync(`${standalone}/server.js`)) {
  console.error("Chưa có bản build. Chạy `pnpm build` trước.");
  process.exit(1);
}
cpSync(`${root}.next/static`, `${standalone}/.next/static`, { recursive: true });
cpSync(`${root}public`, `${standalone}/public`, { recursive: true });
// Biến đã có trong môi trường được ưu tiên hơn file.
if (existsSync(`${root}.env.local`)) process.loadEnvFile(`${root}.env.local`);
process.env.PORT ??= "3100";
process.env.HOSTNAME ??= "localhost";
await import(`${standalone}/server.js`);
