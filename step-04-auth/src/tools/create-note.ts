import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { getCaller } from "../auth/caller";
import { z } from "zod";
import { createNote, NoteSchema, NoteTag } from "../notes/store";
import { withStore } from "./errors";

const CreateNoteOutput = z.object({ note: NoteSchema.describe("The saved note, including its new ID.") });

const CreateNoteInput = z.object({
  title: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .describe("A short title naming the customer and topic, for example \"Karachi Foods: price list request\"."),
  body: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .describe("The note itself, up to 2,000 characters, for example \"Called Ali, wants a price list on Friday.\""),
  tag: NoteTag.default("general").describe(
    "The kind of note: call, meeting, follow_up or general. Defaults to general.",
  ),
});

export function registerCreateNote(server: McpServer): void {
  server.registerTool(
    "create_note",
    {
      title: "Save an account note",
      description:
        "Save a new sales account note, such as what was said on a call or a follow-up to do. Use this when the user wants to write down, record or remember something about a customer. Returns the new note's ID.",
      inputSchema: CreateNoteInput,
      outputSchema: CreateNoteOutput,
      // Writes, but only adds: nothing existing is changed or removed. Not idempotent:
      // calling it twice saves two notes.
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ title, body, tag }, ctx) => {
      const owner = getCaller(ctx);
      const saved = await withStore("save the note", () => createNote(env.NOTES, owner, { title, body, tag }));
      if (!saved.ok) return saved.error;
      const note = saved.value;
      // No resources/list_changed broadcast since step 4: the handler's notifier reaches every
      // listener, from every company, so it would tell other tenants when this user saves a note.
      // Per-user notifications need per-user channels (Durable Objects, step 11).
      return {
        content: [{ type: "text", text: `Saved note ${note.id}: ${note.title}` }],
        structuredContent: { note },
      };
    },
  );
}
