import "server-only";
import * as oidc from "openid-client";
import { env } from "./env";
import type { SessionData, SessionUser } from "./session-store";
import { RefreshRejectedError, type RefreshedTokens } from "./token-refresh";

/**
 * Không đặt ở globalThis: Next đóng gói trang và route handler riêng, mỗi bên có một bản openid-client,
 * và thư viện chỉ nhận Configuration do chính bản đó tạo ra.
 */
let cachedConfig: Promise<oidc.Configuration> | undefined;

/**
 * Trình duyệt gọi Keycloak qua URL công khai, còn server trong Docker phải gọi qua URL nội bộ.
 * Chỉ đổi nơi gửi request; `iss` vẫn được so với URL công khai trong KEYCLOAK_ISSUER.
 */
export function toInternalUrl(url: string, publicIssuer: string, internalOrigin?: string): string {
  if (!internalOrigin) return url;
  const target = new URL(url);
  if (target.origin !== new URL(publicIssuer).origin) return url;
  const internal = new URL(internalOrigin);
  target.protocol = internal.protocol;
  target.host = internal.host;
  // Gán host không có cổng sẽ giữ lại cổng cũ.
  target.port = internal.port;
  return target.toString();
}

async function discover(): Promise<oidc.Configuration> {
  const { KEYCLOAK_ISSUER, KEYCLOAK_INTERNAL_ORIGIN, KEYCLOAK_CLIENT_ID, KEYCLOAK_CLIENT_SECRET } = env();
  const issuer = new URL(KEYCLOAK_ISSUER);
  const execute = [oidc.enableNonRepudiationChecks];
  if (issuer.protocol === "http:") {
    if (issuer.hostname !== "localhost" && issuer.hostname !== "127.0.0.1") {
      throw new Error("KEYCLOAK_ISSUER phải dùng HTTPS khi không chạy trên localhost");
    }
    execute.push(oidc.allowInsecureRequests);
  }
  return oidc.discovery(
    issuer,
    KEYCLOAK_CLIENT_ID,
    undefined,
    oidc.ClientSecretPost(KEYCLOAK_CLIENT_SECRET),
    {
      execute,
      timeout: 5,
      [oidc.customFetch]: (url, options) =>
        fetch(
          toInternalUrl(url, KEYCLOAK_ISSUER, KEYCLOAK_INTERNAL_ORIGIN),
          { ...options, cache: "no-store" } as RequestInit,
        ),
    },
  );
}

function configuration(): Promise<oidc.Configuration> {
  cachedConfig ??= discover().catch((error: unknown) => {
    // Keycloak có thể khởi động sau frontend, nên lần sau thử lại.
    cachedConfig = undefined;
    throw error;
  });
  return cachedConfig;
}

export function callbackUrl(): string {
  return new URL("/api/auth/callback", env().APP_ORIGIN).toString();
}

export async function startLogin(): Promise<{ url: URL; state: string; nonce: string; codeVerifier: string }> {
  const config = await configuration();
  const codeVerifier = oidc.randomPKCECodeVerifier();
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: callbackUrl(),
    scope: "openid profile email",
    code_challenge: await oidc.calculatePKCECodeChallenge(codeVerifier),
    code_challenge_method: "S256",
    state,
    nonce,
    ui_locales: "vi",
  });
  return { url, state, nonce, codeVerifier };
}

/** Client đại diện cho API trong Keycloak; quyền chi tiết nằm dưới tên này. */
const API_CLIENT = "travelbook-api";

type AccessTokenClaims = {
  resource_access?: Record<string, { roles?: string[] } | undefined>;
};

/** Token lấy thẳng từ Keycloak nên chỉ cần đọc; gateway mới là nơi xác minh cho từng request. */
function decodeClaims(jwt: string): AccessTokenClaims {
  const payload = jwt.split(".")[1];
  if (!payload) return {};
  return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as AccessTokenClaims;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function toTokens(
  response: oidc.TokenEndpointResponse & oidc.TokenEndpointResponseHelpers,
  previous?: SessionData,
): RefreshedTokens {
  const claims = response.claims();
  const refreshToken = response.refresh_token ?? previous?.refreshToken;
  const idToken = response.id_token ?? previous?.idToken;
  if (!refreshToken || !idToken) throw new Error("Keycloak không trả đủ refresh token và id token");

  const base: Omit<SessionUser, "permissions"> | undefined = claims
    ? {
        id: claims.sub,
        name: text(claims.name) ?? text(claims.preferred_username) ?? "Bạn",
        email: text(claims.email),
      }
    : previous?.user;
  if (!base) throw new Error("Keycloak không trả thông tin người dùng");

  return {
    user: {
      ...base,
      permissions: decodeClaims(response.access_token).resource_access?.[API_CLIENT]?.roles ?? [],
    },
    accessToken: response.access_token,
    accessTokenExpiresAt: Math.floor(Date.now() / 1000) + (response.expiresIn() ?? 60),
    refreshToken,
    idToken,
  };
}

export async function finishLogin(
  search: string,
  checks: { state: string; nonce: string; codeVerifier: string },
): Promise<RefreshedTokens> {
  const currentUrl = new URL(callbackUrl());
  currentUrl.search = search;
  const response = await oidc.authorizationCodeGrant(await configuration(), currentUrl, {
    pkceCodeVerifier: checks.codeVerifier,
    expectedState: checks.state,
    expectedNonce: checks.nonce,
    idTokenExpected: true,
  });
  return toTokens(response);
}

export async function refreshTokens(session: SessionData): Promise<RefreshedTokens> {
  const config = await configuration();
  try {
    return toTokens(await oidc.refreshTokenGrant(config, session.refreshToken), session);
  } catch (error) {
    if (error instanceof oidc.ResponseBodyError && error.error === "invalid_grant") {
      throw new RefreshRejectedError("Phiên Keycloak đã kết thúc", { cause: error });
    }
    throw error;
  }
}

export async function endSessionUrl(idToken: string): Promise<string> {
  return oidc
    .buildEndSessionUrl(await configuration(), {
      id_token_hint: idToken,
      post_logout_redirect_uri: new URL("/", env().APP_ORIGIN).toString(),
    })
    .toString();
}
