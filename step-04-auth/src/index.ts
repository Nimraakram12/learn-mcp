import { requireMcpAuth } from "@better-auth/mcp";
import { env } from "cloudflare:workers";
import { auth, MCP_RESOURCE } from "./auth/auth";
import { resolveCaller, toAuthInfo } from "./auth/caller";
import { consentPage, signInPage } from "./auth/pages";
import { mcpHandler } from "./mcp";

/**
 * /mcp behind a token. requireMcpAuth checks the token's signature, issuer,
 * audience (our /mcp URL only) and expiry. With no valid token it answers 401
 * with a WWW-Authenticate header pointing at our discovery metadata, which is
 * how Claude and ChatGPT know where to send the user to sign in.
 */
const protectedMcp = requireMcpAuth(
  auth,
  async (request, claims) => {
    const result = await resolveCaller(env.AUTH_DB, claims);
    if (!result.ok) {
      // A real token, but the user can't act in that company (any more): 403, not 401.
      return Response.json({ jsonrpc: "2.0", error: { code: -32003, message: result.reason }, id: null }, { status: 403 });
    }
    const token = request.headers.get("Authorization")?.replace(/^(Bearer|DPoP)\s+/i, "") ?? "";
    return mcpHandler.fetch(request, { authInfo: toAuthInfo(token, claims, result.caller) });
  },
  { resource: MCP_RESOURCE },
);

/**
 * Routes:
 * - /api/auth/*        Better Auth: sign-in, sign-up, OAuth (/oauth2/*), keys (/jwks)
 * - /.well-known/*     discovery metadata clients read after a 401 (served by Better Auth's mcp() plugin)
 * - /sign-in, /consent the pages the OAuth flow sends people to
 * - /mcp               the MCP server, only with a valid token
 */
export default {
  async fetch(request) {
    const { pathname } = new URL(request.url);

    if (pathname.startsWith("/api/auth/") || pathname.startsWith("/.well-known/")) {
      return auth.handler(request);
    }
    if (pathname === "/sign-in" && request.method === "GET") return signInPage();
    if (pathname === "/consent" && request.method === "GET") return consentPage();
    // A browser's CORS preflight never carries a token, so it goes straight to the MCP handler,
    // which answers it and checks the Origin. Every real request still needs a token.
    if (pathname === "/mcp" && request.method === "OPTIONS") return mcpHandler.fetch(request);
    if (pathname === "/mcp") return protectedMcp(request);

    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
