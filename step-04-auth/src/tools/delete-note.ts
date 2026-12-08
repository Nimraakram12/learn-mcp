import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { getCaller } from "../auth/caller";
import { z } from "zod";
import { deleteNote, NoteId } from "../notes/store";
import { toolError, withStore } from "./errors";

const DeleteNoteInput = z.object({ id: NoteId });
const DeleteNoteOutput = z.object({
  id: z.string().describe("The ID of the deleted note."),
  deleted: z.literal(true),
});

export function registerDeleteNote(server: McpServer): void {
  server.registerTool(
    "delete_note",
    {
      title: "Delete an account note",
      description:
        "Permanently delete one sales account note by its ID. This cannot be undone. Use this only when the user asks to delete or remove a specific note; call list_notes first if you need the ID.",
      inputSchema: DeleteNoteInput,
      outputSchema: DeleteNoteOutput,
      // Destructive: hosts should ask the user before running it. Idempotent: deleting
      // the same ID twice leaves the store in the same state.
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ id }, ctx) => {
      const owner = getCaller(ctx);
      const result = await withStore("delete the note", () => deleteNote(env.NOTES, owner, id));
      if (!result.ok) return result.error;
      if (!result.value) {
        return toolError(
          `No note has the ID ${id}, so nothing was deleted. It may already be gone, or the ID may be mistyped.`,
          "Call list_notes to check which notes exist before trying again.",
        );
      }
      // No list_changed broadcast: it would reach other companies (see create-note.ts).
      return {
        content: [{ type: "text", text: `Deleted note ${id}.` }],
        structuredContent: { id, deleted: true as const },
      };
    },
  );
}
