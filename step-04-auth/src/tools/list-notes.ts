import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { getCaller } from "../auth/caller";
import { z } from "zod";
import { listNotes, NoteSummarySchema, NoteTag } from "../notes/store";
import { toolError, withStore } from "./errors";

const ListNotesOutput = z.object({
  notes: z.array(NoteSummarySchema).describe("This page of note summaries, without the note text."),
  nextCursor: z
    .string()
    .nullable()
    .describe("Pass this as cursor to get the next page; null when there are no more notes."),
});

const ListNotesInput = z.object({
  tag: NoteTag.optional().describe("Only show notes with this tag. Leave it out to show all tags."),
  limit: z.number().int().min(1).max(50).default(20).describe("How many notes per page, 1 to 50. Defaults to 20."),
  cursor: z
    .string()
    .max(500)
    .optional()
    .describe("The nextCursor from the previous list_notes call, to get the next page. Leave it out for the first page."),
});

export function registerListNotes(server: McpServer): void {
  server.registerTool(
    "list_notes",
    {
      title: "List account notes",
      description:
        "List the sales account notes, newest page first, as short summaries (ID, title, tag, date) without the full text. Use this to see which notes exist or to find a note's ID. To read one note's full text, use get_note.",
      inputSchema: ListNotesInput,
      outputSchema: ListNotesOutput,
      // Reads only: hosts may run it without asking.
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ tag, limit, cursor }, ctx) => {
      const owner = getCaller(ctx);
      const listed = await withStore("list the notes", () => listNotes(env.NOTES, owner, { limit, cursor, tag }));
      if (!listed.ok) {
        // The usual cause is a made-up or stale cursor, so say how to start over.
        return cursor
          ? toolError("That cursor isn't valid any more.", "Call list_notes again without a cursor to start from the first page.")
          : listed.error;
      }
      const page = listed.value;
      const notes = page.notes;
      const result = { notes, nextCursor: page.nextCursor };
      const summary = notes.length ? `Found ${notes.length} note(s).` : "No notes found.";
      const more = page.nextCursor ? " More notes exist: call list_notes again with nextCursor." : "";
      return {
        content: [{ type: "text", text: summary + more }],
        structuredContent: result,
      };
    },
  );
}
