import { McpServer } from "@modelcontextprotocol/server";
import { registerSummarizeNotes } from "./prompts/summarize-notes";
import { registerNoteResources } from "./resources/notes";
import { registerCreateNote } from "./tools/create-note";
import { registerDeleteNote } from "./tools/delete-note";
import { registerListCompanyMembers } from "./tools/list-company-members";
import { registerGetNote } from "./tools/get-note";
import { registerListNotes } from "./tools/list-notes";

/**
 * The factory: builds a brand-new MCP server for ONE request.
 *
 * createMcpHandler calls this on every request, so nothing a request does can
 * leak into the next one. Never move the server (or any per-request data) to
 * module scope: Cloudflare runs many copies of this Worker, and any copy may
 * answer any request. Data that must last (the notes) lives in Workers KV.
 */
export function createServer(): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-04", version: "1.0.0" });

  registerListNotes(server);
  registerGetNote(server);
  registerCreateNote(server);
  registerDeleteNote(server);
  registerListCompanyMembers(server);

  registerNoteResources(server);

  registerSummarizeNotes(server);

  return server;
}
