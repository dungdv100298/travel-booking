// Sinh type TypeScript từ contract. `--check` báo lỗi nếu type trong repo đã cũ.
import { readFile, writeFile } from "node:fs/promises";
import openapiTS, { astToString } from "openapi-typescript";

const check = process.argv.includes("--check");
const contracts = new URL("../../docs/contracts/", import.meta.url);
const output = new URL("../src/lib/api/", import.meta.url);
let stale = false;

for (const name of ["catalog", "booking", "payment"]) {
  const ast = await openapiTS(new URL(`${name}.yaml`, contracts), { alphabetize: false });
  const content = `// Sinh tự động từ docs/contracts/${name}.yaml bằng \`pnpm gen:api\`. Không sửa tay.\n${astToString(ast)}`;
  const target = new URL(`${name}.gen.ts`, output);
  if (check) {
    const current = await readFile(target, "utf8").catch(() => "");
    if (current !== content) {
      console.error(`${name}.gen.ts không khớp contract. Chạy \`pnpm gen:api\`.`);
      stale = true;
    }
  } else {
    await writeFile(target, content);
    console.log(`Đã ghi ${name}.gen.ts`);
  }
}

process.exit(stale ? 1 : 0);
