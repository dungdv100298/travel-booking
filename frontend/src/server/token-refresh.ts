import type { SessionData, SessionStore } from "./session-store";

/** Làm mới sớm hơn hạn thật để token không hết hạn giữa đường. */
export const REFRESH_MARGIN_SECONDS = 30;
const WAIT_STEP_MS = 100;
const WAIT_LIMIT_MS = 8_000;

export type RefreshedTokens = Pick<
  SessionData,
  "accessToken" | "accessTokenExpiresAt" | "refreshToken" | "idToken" | "user"
>;

/** Keycloak từ chối refresh token: phiên đã hết hoặc bị thu hồi. */
export class RefreshRejectedError extends Error {}

type Options = {
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Trả về session có access token còn hạn, hoặc `null` khi phiên không còn.
 * Lỗi mạng tới Keycloak được ném ra ngoài, không bị coi là đăng xuất.
 */
export async function ensureFreshSession(
  store: SessionStore,
  sessionId: string,
  refresh: (session: SessionData) => Promise<RefreshedTokens>,
  { now = () => Date.now(), wait = sleep }: Options = {},
): Promise<SessionData | null> {
  const isFresh = (session: SessionData) =>
    session.accessTokenExpiresAt - REFRESH_MARGIN_SECONDS > now() / 1000;

  const deadline = now() + WAIT_LIMIT_MS;

  for (;;) {
    const session = await store.touch(sessionId);
    if (!session || isFresh(session)) return session;

    const lock = await store.acquireRefreshLock(sessionId);
    if (!lock) {
      if (now() >= deadline) throw new Error("Hết thời gian chờ làm mới phiên đăng nhập");
      await wait(WAIT_STEP_MS);
      continue;
    }

    try {
      // Request khác có thể đã làm mới xong ngay trước khi ta lấy được khóa.
      const latest = await store.touch(sessionId);
      if (!latest || isFresh(latest)) return latest;

      const next: SessionData = { ...latest, ...(await refresh(latest)) };
      return (await store.replace(sessionId, next)) ? next : null;
    } catch (error) {
      if (error instanceof RefreshRejectedError) {
        await store.destroy(sessionId);
        return null;
      }
      throw error;
    } finally {
      await store.releaseRefreshLock(sessionId, lock);
    }
  }
}
