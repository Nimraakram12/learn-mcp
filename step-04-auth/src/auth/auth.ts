import { env } from "cloudflare:workers";
import { createAuth } from "./create-auth";

/** The one Better Auth instance for this Worker copy, built from the Worker's env. */
export const auth = createAuth({
  baseUrl: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  db: env.AUTH_DB,
});

/** The MCP endpoint URL: the audience every access token must carry. */
export const MCP_RESOURCE = `${env.BETTER_AUTH_URL}/mcp`;
