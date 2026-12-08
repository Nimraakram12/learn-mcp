import { SELF } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchClientMetadataResource } from "../src/auth/cimd-fetch";

const CLIENT_URL = "https://client.example.com/oauth/client.json";

/** Makes the next outbound fetch answer with this status, and records the request it got. */
function answerWith(status: number) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(status === 304 ? null : "{}", { status, headers: status >= 300 && status < 400 ? { Location: "https://elsewhere.example/" } : {} }),
  );
}

describe("CIMD fetcher: a client's ID is its exact URL", () => {
  afterEach(() => vi.restoreAllMocks());

  for (const status of [301, 302, 303, 307, 308]) {
    it(`refuses a ${status} redirect instead of following it`, async () => {
      answerWith(status);
      await expect(fetchClientMetadataResource(CLIENT_URL)).rejects.toThrow(/redirect/);
    });
  }

  it("lets 304 Not Modified through, so Better Auth can revalidate its cached document", async () => {
    const spy = answerWith(304);
    const res = await fetchClientMetadataResource(CLIENT_URL, { headers: { "If-None-Match": '"v1"' } });
    expect(res.status).toBe(304);
    expect(new Headers(spy.mock.calls[0][1]?.headers).get("If-None-Match")).toBe('"v1"');
  });

  it("asks fetch not to follow redirects itself", async () => {
    const spy = answerWith(200);
    await fetchClientMetadataResource(CLIENT_URL);
    expect(spy.mock.calls[0][1]?.redirect).toBe("manual");
  });

  it("refuses plain HTTP", async () => {
    await expect(fetchClientMetadataResource("http://client.example.com/client.json")).rejects.toThrow(/HTTPS/);
  });
});

describe("sign-in protection", () => {
  it("rate-limits repeated failed sign-ins from the same address", async () => {
    const attempt = () =>
      SELF.fetch("http://localhost:8787/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:8787", "X-Forwarded-For": "203.0.113.9" },
        body: JSON.stringify({ email: "nobody@example.com", password: "wrong-password-123" }),
      });
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) statuses.push((await attempt()).status);
    expect(statuses).toContain(429);
  });

  it("refuses a sign-in posted from another website", async () => {
    const res = await SELF.fetch("http://localhost:8787/api/auth/sign-in/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
      body: JSON.stringify({ email: "nobody@example.com", password: "wrong-password-123" }),
    });
    expect(res.status).toBe(403);
  });

  it("answers the browser CORS preflight for /mcp without needing a token", async () => {
    const res = await SELF.fetch("http://localhost:8787/mcp", {
      method: "OPTIONS",
      headers: { Host: "localhost:8787", Origin: "http://localhost:6274", "Access-Control-Request-Method": "POST" },
    });
    expect(res.status).not.toBe(401);
  });

  it("keeps the sign-in page out of other sites' frames", async () => {
    const res = await SELF.fetch("http://localhost:8787/sign-in");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
  });
});
