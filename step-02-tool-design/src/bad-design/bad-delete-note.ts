/**
 * ⚠️ A DELIBERATELY BAD tool, kept for comparison with src/tools/delete-note.ts.
 *
 * It is never registered in src/server.ts, so it is not part of the deployed server.
 * Read it next to the good version and TOOL-DESIGN.md (in this step folder), which
 * explains each problem. Do not copy this pattern.
 */
import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { z } from "zod";

export function registerBadDeleteNote(server: McpServer): void {
  server.registerTool(
    // Problem 1: a vague name. "remove" what? Users say "note", and the name never does.
    "remove",
    {
      // Problem 2: no title, no description. The model must guess what this does from "remove".
      // Problem 3: a loose schema. Any string is accepted, with no format, no limit, no description.
      inputSchema: z.object({ x: z.string() }),
      // Problem 4: no annotations, so the host can't tell this destroys data.
    },
    async ({ x }) => {
      // Problem 5: no check that the note exists, so deleting a mistyped ID "succeeds".
      // Problem 6: it bypasses the store module, so the note's tag index key is left behind.
      await env.NOTES.delete(`note:${x}`);
      // Problem 7: a bare "ok", with no ID and no structured output to confirm what happened.
      return { content: [{ type: "text", text: "ok" }] };
    },
  );
}
