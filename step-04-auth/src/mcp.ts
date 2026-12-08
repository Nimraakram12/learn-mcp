import { createMcpHandler } from "agents/mcp/server";
import { createServer } from "./server";

/**
 * The MCP handler, created once per Worker copy (module scope).
 *
 * The handler itself holds no notes: createServer still builds a fresh server
 * for every request. index.ts reaches it only after the token is checked.
 *
 * Its `notify` (used in step 3 for resources/list_changed) is no longer called:
 * it broadcasts to every listener from every company, so since notes became
 * per-user it would tell other tenants when someone saves a note.
 */
export const mcpHandler = createMcpHandler(createServer, { route: "/mcp" });
