import type { RedisLike } from "@/server/session-store";

/** Redis tối giản trong bộ nhớ, đủ ngữ nghĩa EX / PX / NX / XX mà SessionStore dùng. */
export class MemoryRedis implements RedisLike {
  private readonly data = new Map<string, { value: string; expiresAt: number }>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  private read(key: string): string | null {
    const entry = this.data.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= this.now()) {
      this.data.delete(key);
      return null;
    }
    return entry.value;
  }

  async get(key: string) {
    return this.read(key);
  }

  async getex(key: string, _mode: "EX", seconds: number) {
    const value = this.read(key);
    if (value !== null) this.data.set(key, { value, expiresAt: this.now() + seconds * 1000 });
    return value;
  }

  async getdel(key: string) {
    const value = this.read(key);
    this.data.delete(key);
    return value;
  }

  async del(key: string) {
    return this.data.delete(key) ? 1 : 0;
  }

  async set(key: string, value: string, mode: "EX" | "PX", ttl: number, flag?: "NX" | "XX") {
    const exists = this.read(key) !== null;
    if ((flag === "NX" && exists) || (flag === "XX" && !exists)) return null;
    this.data.set(key, { value, expiresAt: this.now() + (mode === "EX" ? ttl * 1000 : ttl) });
    return "OK";
  }

  async eval(_script: string, _keys: number, key: string, arg: string) {
    return this.read(key) === arg ? this.del(key) : 0;
  }

  keys() {
    return [...this.data.keys()];
  }
}
