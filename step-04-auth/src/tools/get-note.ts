import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { getCaller } from "../auth/caller";
import { z } from "zod";
import { getNote, NoteId, NoteSchema } from "../notes/store";
import { toolError, withStore } from "./errors";

const GetNoteInput = z.object({ id: NoteId });
const GetNoteOutput = z.object({ note: NoteSchema });

export function registerGetNote(server: McpServer): void {
  server.registerTool(
    "get_note",
    {
      title: "Read an account note",
      description:
        "Read the full text of one sales account note by its ID. If you don't have the ID, call list_notes first to find it.",
      inputSchema: GetNoteInput,
      outputSchema: GetNoteOutput,
      // Reads only: hosts may run it without asking.
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ id }, ctx) => {
      const owner = getCaller(ctx);
      const found = await withStore("read the note", () => getNote(env.NOTES, owner, id));
      if (!found.ok) return found.error;
      const note = found.value;
      if (!note) {
        return toolError(
          `No note has the ID ${id}. It may have been deleted, or the ID may be mistyped.`,
          "Call list_notes to see the notes that exist and their IDs.",
        );
      }
      return {
        content: [{ type: "text", text: `Note ${note.id}: "${note.title}" (${note.tag}, ${note.createdAt}).` }],
        structuredContent: { note },
      };
    },
  );
}
