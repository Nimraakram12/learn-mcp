import { createMcpHandler } from "agents/mcp/server";
import { createServer } from "./server";

// Created once, when the Worker starts. It holds no request data: it only knows
// how to speak MCP at /mcp and calls createServer() for every request.
const mcpHandler = createMcpHandler(createServer, { route: "/mcp" });

// Export an object with fetch, not the handler itself: Wrangler would treat a
// bare function default export as a different kind of entry point.
export default {
  fetch(request, env, ctx) {
    return mcpHandler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
