// Backend giả cho Playwright: gateway, OIDC và vài API điều khiển kịch bản, trên một cổng.
import { createServer } from "node:http";
import { getResponse } from "msw";
import { MockDb } from "./db.ts";
import { createHandlers } from "./handlers.ts";
import { MockOidc } from "./oidc.ts";

const port = Number(process.env.MOCK_PORT ?? 8190);
const origin = `http://localhost:${port}`;

let db = new MockDb();
const oidc = new MockOidc(origin);
const handlers = createHandlers(
  () => db,
  (request) => oidc.authenticate(request),
);

type Control = { reset?: boolean; holdSeconds?: number; sellOut?: number; accessTokenSeconds?: number; revokeSessions?: boolean };

function control(body: Control): Response {
  if (body.reset) {
    db = new MockDb();
    oidc.accessTokenSeconds = 900;
    oidc.refreshCount = 0;
  }
  if (body.holdSeconds) db.holdSeconds = body.holdSeconds;
  if (body.sellOut) db.sellOut(body.sellOut);
  if (body.accessTokenSeconds) oidc.accessTokenSeconds = body.accessTokenSeconds;
  if (body.revokeSessions) oidc.revokeSessions();
  return Response.json({ refreshCount: oidc.refreshCount });
}

async function respond(request: Request): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname === "/__mock") return control(request.method === "POST" ? ((await request.json()) as Control) : {});
  const response = (await oidc.handle(request)) ?? (await getResponse(handlers, request));
  return response ?? Response.json({ title: "Not found", status: 404, code: "NOT_FOUND", detail: pathname }, { status: 404 });
}

createServer(async (incoming, outgoing) => {
  const chunks: Buffer[] = [];
  for await (const chunk of incoming) chunks.push(chunk as Buffer);
  const headers = new Headers();
  for (const [name, value] of Object.entries(incoming.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(",") : value);
  }
  const body = Buffer.concat(chunks);
  const request = new Request(new URL(incoming.url ?? "/", origin), {
    method: incoming.method,
    headers,
    body: body.length > 0 ? body : undefined,
  });
  const response = await respond(request).catch((error: unknown) => {
    console.error(error);
    return new Response("Mock lỗi", { status: 500 });
  });
  outgoing.writeHead(response.status, Object.fromEntries(response.headers));
  outgoing.end(Buffer.from(await response.arrayBuffer()));
}).listen(port, () => console.log(`Mock backend: ${origin}`));
