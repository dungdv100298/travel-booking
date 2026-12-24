import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const SESSION_IDLE_SECONDS = 30 * 60;
export const LOGIN_TTL_SECONDS = 10 * 60;
const LOCK_TTL_MS = 10_000;

export type SessionUser = {
  id: string;
  name: string;
  email: string | null;
  /** Quyền chi tiết của API, ví dụ `property:write`. Chỉ dùng để hiện hoặc ẩn giao diện. */
  permissions: string[];
};

export type SessionData = {
  user: SessionUser;
  csrfToken: string;
  accessToken: string;
  /** Epoch giây. */
  accessTokenExpiresAt: number;
  refreshToken: string;
  idToken: string;
};

export type LoginAttempt = {
  codeVerifier: string;
  nonce: string;
  returnTo: string;
};

/** Phần của Redis mà session cần, để test thay được bằng bản trong bộ nhớ. */
export type RedisLike = {
  get(key: string): Promise<string | null>;
  getex(key: string, mode: "EX", seconds: number): Promise<string | null>;
  getdel(key: string): Promise<string | null>;
  del(key: string): Promise<number>;
  set(key: string, value: string, mode: "EX", seconds: number): Promise<unknown>;
  set(key: string, value: string, mode: "EX", seconds: number, flag: "XX"): Promise<unknown>;
  set(key: string, value: string, mode: "PX", ms: number, flag: "NX"): Promise<unknown>;
  eval(script: string, keyCount: number, key: string, arg: string): Promise<unknown>;
};

export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const left = createHash("sha256").update(a).digest();
  const right = createHash("sha256").update(b).digest();
  return timingSafeEqual(left, right);
}

/** Redis chỉ giữ hash của session id: đọc được Redis cũng không dựng lại được cookie. */
function digest(id: string): string {
  return createHash("sha256").update(id).digest("base64url");
}

const RELEASE_LOCK = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;

export class SessionStore {
  constructor(private readonly redis: RedisLike) {}

  async create(data: SessionData): Promise<string> {
    const id = randomToken();
    await this.redis.set(`session:${digest(id)}`, JSON.stringify(data), "EX", SESSION_IDLE_SECONDS);
    return id;
  }

  /** Đọc và gia hạn thời gian chờ 30 phút. */
  async touch(id: string): Promise<SessionData | null> {
    const raw = await this.redis.getex(`session:${digest(id)}`, "EX", SESSION_IDLE_SECONDS);
    return raw ? (JSON.parse(raw) as SessionData) : null;
  }

  /** `XX`: không hồi sinh session vừa bị đăng xuất trong lúc đang làm mới token. */
  async replace(id: string, data: SessionData): Promise<boolean> {
    const result = await this.redis.set(
      `session:${digest(id)}`,
      JSON.stringify(data),
      "EX",
      SESSION_IDLE_SECONDS,
      "XX",
    );
    return result !== null;
  }

  async destroy(id: string): Promise<void> {
    await this.redis.del(`session:${digest(id)}`);
  }

  async saveLogin(state: string, attempt: LoginAttempt): Promise<void> {
    await this.redis.set(`login:${digest(state)}`, JSON.stringify(attempt), "EX", LOGIN_TTL_SECONDS);
  }

  /** Dùng một lần. */
  async takeLogin(state: string): Promise<LoginAttempt | null> {
    const raw = await this.redis.getdel(`login:${digest(state)}`);
    return raw ? (JSON.parse(raw) as LoginAttempt) : null;
  }

  /**
   * Chỉ một request được làm mới token: refresh token xoay vòng sau mỗi lần dùng,
   * gửi hai lần thì Keycloak coi là bị lộ và hủy cả phiên.
   */
  async acquireRefreshLock(id: string): Promise<string | null> {
    const owner = randomToken();
    const result = await this.redis.set(`session-lock:${digest(id)}`, owner, "PX", LOCK_TTL_MS, "NX");
    return result === null ? null : owner;
  }

  async releaseRefreshLock(id: string, owner: string): Promise<void> {
    await this.redis.eval(RELEASE_LOCK, 1, `session-lock:${digest(id)}`, owner);
  }
}
