import { createMcpHandler } from "agents/mcp/server";
import { createServer } from "./server";

/**
 * The MCP handler, created once per Worker copy (module scope).
 *
 * It lives in its own module so tools can reach `mcpHandler.notify` to tell
 * listening clients that the list of notes changed. The handler itself holds
 * no notes: createServer still builds a fresh server for every request.
 *
 * Limit: notifications travel on an in-memory bus, so a client listening on
 * one Worker copy only hears about changes made by that same copy. That is
 * reliable under `npm run dev` (one copy) but not once deployed.
 */
export const mcpHandler = createMcpHandler(createServer, { route: "/mcp" });
