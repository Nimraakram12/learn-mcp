# Bad vs good: two versions of the delete tool

Both tools delete a note from the same Workers KV store. The model never reads either file: it sees only what `tools/list` sends, which is the name, title, description, input schema and annotations. So the comparison below is really about **what the model and the host can see**.

- Bad: [`src/bad-design/bad-delete-note.ts`](src/bad-design/bad-delete-note.ts) (not registered, never deployed)
- Good: [`src/tools/delete-note.ts`](src/tools/delete-note.ts)

## What `tools/list` shows for each

**Bad**

```json
{ "name": "remove", "inputSchema": { "type": "object", "properties": { "x": { "type": "string" } }, "required": ["x"] } }
```

**Good** (shortened)

```json
{
  "name": "delete_note",
  "title": "Delete an account note",
  "description": "Permanently delete one sales account note by its ID. This cannot be undone. Use this only when the user asks to delete or remove a specific note; call list_notes first if you need the ID.",
  "inputSchema": { "properties": { "id": { "type": "string", "pattern": "^note_[a-f0-9]{12}$", "description": "The note's ID, for example \"note_3f9a1c0b7d2e\", as returned by list_notes or create_note." } } },
  "outputSchema": { "properties": { "id": { "type": "string" }, "deleted": { "const": true } } },
  "annotations": { "readOnlyHint": false, "destructiveHint": true, "idempotentHint": true }
}
```

## Side by side

| Design choice | Bad `remove` | Good `delete_note` | Why it changes the model's behaviour |
| --- | --- | --- | --- |
| Name | `remove` | `delete_note` | Some clients, claude.ai among them, search tool names for the user's words before showing tools to the model. "Delete my note about Karachi Foods" matches `delete_note`; `remove` may never be shown, or may be picked for anything removable. |
| Description | none | what it does, that it can't be undone, when to use it, and where to get the ID | The description is the only explanation the model reads. Without one it guesses, and a guess on a delete tool is how the wrong note disappears. |
| Input schema | `x`: any string | `id`: must match `note_` + 12 hex characters, with an example | A parameter named `x` tells the model nothing, so it may pass a title ("Karachi Foods") instead of an ID. The pattern rejects that before any data is touched, and its message says what an ID looks like. |
| Annotations | none | `destructiveHint: true` | With no annotations the host must assume the worst for every tool. With them, the host knows exactly which tool to ask the user about before running it. |
| Missing note | says "ok" | `isError: true` and "call list_notes to check" | "ok" makes the model tell the user the note was deleted when nothing was. A recoverable error gives it a next step. |
| Output | bare "ok" | `{ id, deleted: true }` plus a short summary | The model (and later a widget) can confirm which note went, instead of trusting a word. |
| Storage | deletes the KV key directly | goes through `deleteNote` in the store module | The bad version leaves the note's tag index key behind, so `list_notes` with a tag would still show a deleted note. One module owning storage keeps both keys in step. |

## Why the good version gets called correctly more often

1. **It can be found.** Its name uses the user's own word, "note", and the verb they use, "delete".
2. **It can be chosen.** The description says when to use it and points to `list_notes` for the ID, so the model calls the tools in the right order instead of inventing an ID.
3. **Wrong calls fail early and clearly.** A title passed as an ID is rejected by the schema with a message that explains the right format, so the model corrects itself on the next call.
4. **The host can protect the user.** `destructiveHint` lets Claude and ChatGPT ask before deleting, which is the last line of defence against the wrong note going.
5. **The result can be trusted.** A not-found delete is an error, not "ok", so the model never reports a deletion that didn't happen.

The tools do the same work in the database. Everything that makes the good one safer is in the parts the model and the host read.
