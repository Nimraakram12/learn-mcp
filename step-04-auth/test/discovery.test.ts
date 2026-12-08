import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

// The metadata Claude and ChatGPT read after a 401 to find where to sign in.
describe("OAuth discovery", () => {
  it("publishes protected-resource metadata for /mcp, pointing at our auth server", async () => {
    const res = await SELF.fetch("http://localhost:8787/.well-known/oauth-protected-resource/mcp");
    expect(res.status).toBe(200);
    const meta = await res.json<any>();
    expect(meta.resource).toBe("http://localhost:8787/mcp");
    expect(meta.authorization_servers).toHaveLength(1);
  });

  it("publishes authorization-server metadata that prefers CIMD and still offers DCR", async () => {
    const prm = await (await SELF.fetch("http://localhost:8787/.well-known/oauth-protected-resource/mcp")).json<any>();
    const issuer = new URL(prm.authorization_servers[0]);
    const res = await SELF.fetch(`http://localhost:8787/.well-known/oauth-authorization-server${issuer.pathname}`);
    expect(res.status).toBe(200);
    const meta = await res.json<any>();
    expect(meta.client_id_metadata_document_supported).toBe(true);
    expect(meta.registration_endpoint).toBeDefined();
    expect(meta.code_challenge_methods_supported).toContain("S256");
  });

  it("serves the sign-in and consent pages", async () => {
    for (const path of ["/sign-in", "/consent"]) {
      const res = await SELF.fetch(`http://localhost:8787${path}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/html");
    }
  });
});
