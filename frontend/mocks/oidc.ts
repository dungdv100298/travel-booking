// Nhà cung cấp OIDC tối giản thay cho Keycloak khi chạy Playwright với mock.
// Có kiểm tra PKCE, client secret và xoay vòng refresh token để BFF được thử đúng luồng.
import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import type { Actor } from "./db.ts";

export const CLIENT_ID = "travelbook-web";
export const CLIENT_SECRET = "mock-client-secret";
const REALM_PATH = "/realms/travelbook";

type User = Actor & { email: string; roles: string[] };

export const users: User[] = [
  { id: "00000000-0000-4000-8000-000000000001", name: "Nguyễn Văn An", email: "client1@travelbook.dev", roles: ["client"], permissions: ["booking:create"] },
  { id: "00000000-0000-4000-8000-000000000002", name: "Trần Thị Bình", email: "client2@travelbook.dev", roles: ["client"], permissions: ["booking:create"] },
  { id: "00000000-0000-4000-8000-000000000003", name: "Công ty Lữ Hành Sông Hồng", email: "supplier1@travelbook.dev", roles: ["supplier"], permissions: ["property:write", "inventory:write"] },
  { id: "00000000-0000-4000-8000-000000000004", name: "Phạm Minh", email: "staff1@travelbook.dev", roles: ["staff"], permissions: ["property:review"] },
];

type Code = { user: User; challenge: string; nonce: string; redirectUri: string };

export class MockOidc {
  accessTokenSeconds = 900;
  /** Số lần đổi refresh token, để test kiểm tra chỉ làm mới một lần. */
  refreshCount = 0;
  private readonly keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  private readonly codes = new Map<string, Code>();
  private readonly refreshTokens = new Map<string, User>();
  private readonly origin: string;

  constructor(origin: string) {
    this.origin = origin;
  }

  get issuer() {
    return `${this.origin}${REALM_PATH}`;
  }

  revokeSessions() {
    this.refreshTokens.clear();
  }

  private jwt(claims: Record<string, unknown>, seconds: number): string {
    const now = Math.floor(Date.now() / 1000);
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const input = `${encode({ alg: "RS256", kid: "mock", typ: "JWT" })}.${encode({ iss: this.issuer, iat: now, exp: now + seconds, ...claims })}`;
    return `${input}.${sign("sha256", Buffer.from(input), this.keys.privateKey).toString("base64url")}`;
  }

  authenticate(request: Request): Actor | null {
    const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
    const payload = token?.split(".")[1];
    if (!payload) return null;
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString()) as { sub: string; exp: number };
    if (claims.exp <= Date.now() / 1000) return null;
    return users.find((user) => user.id === claims.sub) ?? null;
  }

  private tokens(user: User, nonce?: string) {
    const refreshToken = randomUUID();
    this.refreshTokens.set(refreshToken, user);
    return Response.json({
      token_type: "Bearer",
      expires_in: this.accessTokenSeconds,
      access_token: this.jwt(
        {
          sub: user.id,
          aud: "travelbook-api",
          realm_access: { roles: user.roles },
          resource_access: { "travelbook-api": { roles: user.permissions } },
        },
        this.accessTokenSeconds,
      ),
      refresh_token: refreshToken,
      id_token: this.jwt(
        { sub: user.id, aud: CLIENT_ID, name: user.name, email: user.email, ...(nonce ? { nonce } : {}) },
        300,
      ),
    });
  }

  async handle(request: Request): Promise<Response | null> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith(REALM_PATH)) return null;
    const endpoint = url.pathname.slice(REALM_PATH.length);

    switch (endpoint) {
      case "/.well-known/openid-configuration":
        return Response.json({
          issuer: this.issuer,
          authorization_endpoint: `${this.issuer}/protocol/openid-connect/auth`,
          token_endpoint: `${this.issuer}/protocol/openid-connect/token`,
          jwks_uri: `${this.issuer}/protocol/openid-connect/certs`,
          end_session_endpoint: `${this.issuer}/protocol/openid-connect/logout`,
          response_types_supported: ["code"],
          subject_types_supported: ["public"],
          id_token_signing_alg_values_supported: ["RS256"],
          code_challenge_methods_supported: ["S256"],
        });
      case "/protocol/openid-connect/certs":
        return Response.json({
          keys: [{ ...this.keys.publicKey.export({ format: "jwk" }), kid: "mock", alg: "RS256", use: "sig" }],
        });
      case "/protocol/openid-connect/auth":
        return request.method === "POST" ? this.authorize(request, url) : loginPage();
      case "/protocol/openid-connect/token":
        return this.token(request);
      case "/protocol/openid-connect/logout":
        return Response.redirect(url.searchParams.get("post_logout_redirect_uri") ?? "/", 302);
      default:
        return new Response("Not found", { status: 404 });
    }
  }

  private async authorize(request: Request, url: URL): Promise<Response> {
    const form = new URLSearchParams(await request.text());
    const user = users.find((item) => item.email === form.get("username"));
    const query = url.searchParams;
    if (!user || form.get("password") !== "Dev@12345") return loginPage("Sai email hoặc mật khẩu");
    if (query.get("code_challenge_method") !== "S256") return new Response("PKCE required", { status: 400 });
    const code = randomUUID();
    const redirectUri = query.get("redirect_uri")!;
    this.codes.set(code, { user, challenge: query.get("code_challenge")!, nonce: query.get("nonce")!, redirectUri });
    const target = new URL(redirectUri);
    target.searchParams.set("code", code);
    target.searchParams.set("state", query.get("state")!);
    return Response.redirect(target.toString(), 302);
  }

  private async token(request: Request): Promise<Response> {
    const form = new URLSearchParams(await request.text());
    const invalid = () => Response.json({ error: "invalid_grant" }, { status: 400 });
    if (form.get("client_id") !== CLIENT_ID || form.get("client_secret") !== CLIENT_SECRET) {
      return Response.json({ error: "invalid_client" }, { status: 401 });
    }
    if (form.get("grant_type") === "refresh_token") {
      const token = form.get("refresh_token") ?? "";
      const user = this.refreshTokens.get(token);
      // Mỗi refresh token chỉ dùng được một lần.
      this.refreshTokens.delete(token);
      if (!user) return invalid();
      this.refreshCount += 1;
      return this.tokens(user);
    }
    const code = form.get("code") ?? "";
    const entry = this.codes.get(code);
    this.codes.delete(code);
    const challenge = createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url");
    if (!entry || entry.challenge !== challenge || entry.redirectUri !== form.get("redirect_uri")) return invalid();
    return this.tokens(entry.user, entry.nonce);
  }
}

function loginPage(error = ""): Response {
  // Cùng id với trang đăng nhập Keycloak, để test dùng chung một hàm đăng nhập.
  return new Response(
    `<!doctype html><html lang="vi"><title>Mock Keycloak</title><form method="post">
<p>${error}</p><label>Email <input id="username" name="username"></label>
<label>Mật khẩu <input id="password" name="password" type="password"></label>
<button id="kc-login">Đăng nhập</button></form></html>`,
    { headers: { "content-type": "text/html; charset=utf-8" } },
  );
}
