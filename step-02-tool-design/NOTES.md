**Live MCP URL:** https://learn-mcp-step-02.nimra-akram.workers.dev/mcp

# Step 02 notes: Designing good tools

Stockroom's account notes for sales reps: four tools, `list_notes`, `get_note`, `create_note` and `delete_note`, stored in Workers KV, on the same stateless `createMcpHandler` server as step 1.

## The tools

| Tool | What it does | Input | Annotations |
| --- | --- | --- | --- |
| `list_notes` | One page of summaries (ID, title, tag, date), no text | `tag` (enum, optional), `limit` (1 to 50, default 20), `cursor` | read-only, idempotent |
| `get_note` | One note's full text | `id` (`note_` + 12 hex characters) | read-only, idempotent |
| `create_note` | Saves a note and returns its ID | `title` (1 to 100), `body` (1 to 2,000), `tag` (`call`, `meeting`, `follow_up`, `general`; default `general`) | write, not destructive, not idempotent |
| `delete_note` | Permanently deletes one note | `id` | destructive, idempotent |

Every tool returns `structuredContent` matching an `outputSchema`, plus a short text summary. The shapes come from one place, `NoteSchema` and `NoteSummarySchema` in `src/notes/store.ts`. A note's `body` is described as user-written data, not instructions.

Errors are returned as `isError: true` results that say what went wrong and what to do next (for example "Call list_notes to see the notes that exist"), never thrown. `src/tools/errors.ts` holds the helper.

## Storage

- Notes live in the KV namespace `learn-mcp-step-02-notes`, bound as `NOTES` (ID in `wrangler.jsonc`; not a secret). Never in memory: many copies of the Worker answer calls, so only a shared store is seen by all of them.
- Keys: `note:<id>` holds the note (with its summary as KV metadata), and `tag:<tag>:<id>` is a small tag index so a tag filter lists only that tag's notes.
- KV is eventually consistent: a new note can take up to about a minute to appear in other regions.

## Run, test, deploy

```powershell
cd step-02-tool-design
npm install
npm run dev        # http://localhost:8787/mcp, simulated KV
npm test           # 7 tests in the Workers runtime
npm run typecheck
npm run deploy
```

Tests cover 20 concurrent creates read back from KV, a tag filter across more than one page, delete (and a second delete as an error), annotations from `tools/list`, a malformed ID, a tag outside the enum, and a missing note.

## Bad vs good design

`src/bad-design/bad-delete-note.ts` is a deliberately bad delete tool (`remove`, no description, `{ x: string }`, no annotations, says "ok" even when nothing was deleted). It is not registered, so it never deploys. `TOOL-DESIGN.md` compares it with `delete_note`.

## What I found

- **Bug found by a test:** `list_notes` first filtered tags after fetching one page, so with more than 20 notes a tagged note could be missed ("No notes found"). The tag index fixed it, and the test now uses 26 notes.
- **Not testable locally:** local KV ignores an invalid cursor instead of failing, so the bad-cursor error message is handled in code but has no test.
- **Tool selection in Claude and ChatGPT:** for five prompts that never named a tool (save a call, save a meeting, list notes, ask what Ali wanted, remove the Lahore Traders note), both clients picked the right tool every time.
- **No confirmation before delete:** neither client asked before `delete_note`, even though it is marked `destructiveHint: true`. Annotations are hints the host may act on, not a guarantee; a server-side confirmation comes in step 16.
- **Duplicate notes:** ChatGPT saved the Ali note twice. `create_note` is not idempotent, so a retry creates a second note.

Screenshots: `claude.png` (the expanded create_note call), `chatgpt.png` (notes listed), plus `claude-delete.png` and `chatgpt-delete.png`.

## Practice questions

Practice: 1 B, 2 A, 3 C, 4 B, 5 A, 6 B, 7 D, 8 A, 9 B, 10 A. Score 7 out of 10 (missed 4, 9 and 10).
## Reflection

- **What I learned:** The model picks the right tool by reading the tool names and descriptions.
- **What was hard and how I got past it:** The connector said "Sign-in required" because I forgot to add `/mcp` to the URL. I removed the connector and added it again with the full URL ending in `/mcp`.
- **What I will learn next on my own:** How to make the server ask before deleting.
