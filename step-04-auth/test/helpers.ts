import { SELF } from "cloudflare:test";
import { auth, MCP_RESOURCE } from "../src/auth/auth";

let nextId = 1;
let userCount = 0;

export interface TestUser {
  userId: string;
  orgId: string;
  token: string;
}

/**
 * Signs up a fresh user (which also creates their personal company, with them as admin)
 * and gives them an access token signed by our own auth server, like the one Claude
 * gets after the OAuth flow: same keys, issuer, audience and claims.
 */
export async function newUser(): Promise<TestUser> {
  const n = ++userCount;
  const { user } = await auth.api.signUpEmail({
    body: { name: `Test user ${n}`, email: `user${n}-${crypto.randomUUID()}@example.com`, password: "correct-horse-battery" },
  });
  const orgId = await firstOrgId(user.id);
  return { userId: user.id, orgId, token: await tokenFor(user.id, orgId) };
}

async function firstOrgId(userId: string): Promise<string> {
  const { env } = await import("cloudflare:test");
  const row = await env.AUTH_DB.prepare("SELECT organizationId FROM member WHERE userId = ?").bind(userId).first<{ organizationId: string }>();
  if (!row) throw new Error("test user has no company");
  return row.organizationId;
}

/** A token for this user in this company. Extra claims override the defaults (for bad-token tests). */
export async function tokenFor(userId: string, orgId: string, extra: Record<string, unknown> = {}): Promise<string> {
  const { token } = await auth.api.signJWT({
    body: { payload: { sub: userId, iss: (await auth.$context).baseURL, aud: MCP_RESOURCE, azp: "test-client", scope: "openid", org_id: orgId, ...extra } },
  });
  return token;
}

/** One MCP request with the 2026-07-28 envelope and headers. Returns the raw HTTP response. */
export async function mcpFetch(method: string, params: Record<string, unknown>, token?: string): Promise<Response> {
  const name = typeof params.name === "string" ? params.name : typeof params.uri === "string" ? params.uri : undefined;
  return SELF.fetch("http://localhost:8787/mcp", {
    method: "POST",
    headers: {
      // Real clients always send Host; the SDK refuses localhost requests without it.
      Host: "localhost:8787",
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
      "Mcp-Method": method,
      ...(name ? { "Mcp-Name": name } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: nextId++,
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
}

/** An MCP request that must succeed at the HTTP level; returns the JSON-RPC reply. */
export async function rpc(method: string, params: Record<string, unknown>, token: string): Promise<any> {
  // any: the reply is untyped JSON from the wire; each test checks the shape it needs.
  const res = await mcpFetch(method, params, token);
  const text = await res.text();
  const json = text.trimStart().startsWith("{")
    ? text
    : (text.split("\n").find((l) => l.startsWith("data:")) ?? "").slice("data:".length);
  return JSON.parse(json);
}
