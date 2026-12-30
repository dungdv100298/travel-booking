import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife } from "next/cache";
import { parsePolicy, type Policy, type PolicyId } from "@/lib/policy";

/** File nằm trong bản build (outputFileTracingIncludes) nên chỉ đổi khi deploy. */
export async function getPolicy(id: PolicyId): Promise<Policy> {
  "use cache";
  cacheLife("max");
  return parsePolicy(await readFile(path.join(process.cwd(), "content/policies", `${id}.md`), "utf8"));
}
