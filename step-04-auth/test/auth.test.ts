import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { mcpFetch, newUser, rpc, tokenFor } from "./helpers";

describe("/mcp requires a valid token", () => {
  it("answers 401 with a pointer to the discovery metadata when there is no token", async () => {
    const res = await mcpFetch("tools/list", {});
    expect(res.status).toBe(401);
    expect(res.headers.get("WWW-Authenticate")).toContain("resource_metadata=");
    expect(res.headers.get("WWW-Authenticate")).toContain("/.well-known/oauth-protected-resource");
  });

  it("rejects a token that is not ours", async () => {
    const res = await mcpFetch("tools/list", {}, "not-a-real-token");
    expect(res.status).toBe(401);
  });

  it("rejects a token minted for another server (wrong audience)", async () => {
    const user = await newUser();
    const token = await tokenFor(user.userId, user.orgId, { aud: "https://other-server.example.com/mcp" });
    expect((await mcpFetch("tools/list", {}, token)).status).toBe(401);
  });

  it("rejects an expired token", async () => {
    const user = await newUser();
    const token = await tokenFor(user.userId, user.orgId, { exp: Math.floor(Date.now() / 1000) - 60 });
    expect((await mcpFetch("tools/list", {}, token)).status).toBe(401);
  });

  it("answers a valid token", async () => {
    const user = await newUser();
    const reply = await rpc("tools/list", {}, user.token);
    expect(reply.result.tools.length).toBeGreaterThan(0);
  });
});

describe("the caller comes from the token and the membership table", () => {
  it("gives a new user a personal company in which they are admin", async () => {
    const user = await newUser();
    const row = await env.AUTH_DB.prepare("SELECT role FROM member WHERE userId = ? AND organizationId = ?")
      .bind(user.userId, user.orgId)
      .first<{ role: string }>();
    expect(row?.role).toBe("admin");
  });

  it("refuses a token for a company the user doesn't belong to", async () => {
    const alice = await newUser();
    const bob = await newUser();
    const token = await tokenFor(alice.userId, bob.orgId);
    expect((await mcpFetch("tools/list", {}, token)).status).toBe(403);
  });

  it("refuses a token without a company", async () => {
    const user = await newUser();
    const token = await tokenFor(user.userId, user.orgId, { org_id: undefined });
    expect((await mcpFetch("tools/list", {}, token)).status).toBe(403);
  });

  it("notices a removal on the very next call, even with the same token", async () => {
    const user = await newUser();
    expect((await mcpFetch("tools/list", {}, user.token)).status).toBe(200);
    await env.AUTH_DB.prepare("DELETE FROM member WHERE userId = ?").bind(user.userId).run();
    expect((await mcpFetch("tools/list", {}, user.token)).status).toBe(403);
  });
});
