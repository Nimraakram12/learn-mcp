import type { AuthInfo, ServerContext } from "@modelcontextprotocol/server";
import type { JWTPayload } from "jose";

/** Who is calling, as every tool sees it. */
export interface Caller {
  userId: string;
  /** The company chosen when the user connected: from the verified token, never from tool input. */
  orgId: string;
  /** The user's role in that company right now, read from the database on this request. */
  role: "admin" | "member";
}

export type CallerResult = { ok: true; caller: Caller } | { ok: false; reason: string };

/**
 * Turns a verified access token into a Caller.
 *
 * The token's signature, issuer, audience and expiry were already checked by
 * requireMcpAuth. Here we trust only its `sub` (user) and `org_id` (company),
 * and look the membership up in D1 on every request, so a removal or a
 * demotion takes effect on the user's very next call.
 */
export async function resolveCaller(db: D1Database, claims: JWTPayload): Promise<CallerResult> {
  const userId = typeof claims.sub === "string" ? claims.sub : "";
  const orgId = typeof claims.org_id === "string" ? claims.org_id : "";
  if (!userId || !orgId) {
    return { ok: false, reason: "This token names no user or company. Disconnect and connect the server again." };
  }

  const member = await db
    .prepare("SELECT role FROM member WHERE userId = ? AND organizationId = ?")
    .bind(userId, orgId)
    .first<{ role: string }>();
  if (!member) {
    return { ok: false, reason: "You are no longer a member of the company you connected with. Ask its admin, or connect again." };
  }

  // Better Auth stores roles as a comma-separated list. An owner has every admin right.
  const roles = member.role.split(",").map((r) => r.trim());
  const role = roles.includes("admin") || roles.includes("owner") ? "admin" : "member";
  return { ok: true, caller: { userId, orgId, role } };
}

/** Packs the Caller into the auth info the MCP handler passes, untouched, to every tool. */
export function toAuthInfo(token: string, claims: JWTPayload, caller: Caller): AuthInfo {
  return {
    token,
    clientId: typeof claims.azp === "string" ? claims.azp : "unknown",
    scopes: typeof claims.scope === "string" ? claims.scope.split(" ") : [],
    expiresAt: claims.exp,
    extra: { caller },
  };
}

/**
 * Inside a tool, resource or prompt: the Caller for this request.
 * Throws if it's missing, which only happens if /mcp is reached without auth (a bug).
 */
export function getCaller(ctx: ServerContext): Caller {
  const caller = ctx.http?.authInfo?.extra?.caller as Caller | undefined;
  if (!caller) throw new Error("No authenticated caller on this request.");
  return caller;
}
