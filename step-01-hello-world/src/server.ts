import { McpServer } from "@modelcontextprotocol/server";
import { registerGetTime } from "./tools/get-time";
import { registerGreet } from "./tools/greet";

/**
 * The factory: builds a brand-new MCP server for ONE request.
 *
 * createMcpHandler calls this on every request, so nothing a request does can
 * leak into the next one. Never move the server (or any per-request data) to
 * module scope: Cloudflare runs many copies of this Worker, and any copy may
 * answer any request.
 */
export function createServer(): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-01", version: "1.0.0" });

  registerGreet(server);
  registerGetTime(server);

  return server;
}
