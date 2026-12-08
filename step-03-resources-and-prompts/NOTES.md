**Live MCP URL:** https://learn-mcp-step-03.nimra-akram.workers.dev/mcp

# Step 03 notes: Resources and prompts

## Tool, resource or prompt?

The rule I used: **the model acts → tool; the app or user attaches data → resource; the user starts a template → prompt.**

| Feature | Primitive | Why |
| --- | --- | --- |
| `list_notes` | Tool | The model decides when it needs to look up notes, and it takes filters (tag, page). |
| `get_note` | Tool | The model fetches a note mid-task. It overlaps with the resource, on purpose: clients that don't show resources (ChatGPT today) still reach the text. |
| `create_note` | Tool | It changes data. Only tools can write; resources are read-only. |
| `delete_note` | Tool (destructive) | It changes data and can't be undone, so it is a tool with `destructiveHint: true`. |
| `note://{id}` | Resource | A fixed document at an address that the user or app chooses to attach as context, like attaching a file. No side effects. |
| `summarize_notes` | Prompt | A template the user starts on purpose. It doesn't hold data; it tells the model to use the tools. |

**Suggested moves**

- **Nothing moves now.** Each feature fits its primitive.
- **`summarize_notes` → a skill in step 10.** It is a reusable procedure, and a skill is found by the model in any client, while a prompt needs a menu many clients don't show.
- **Keep `get_note` beside the resource.** Removing it would leave ChatGPT with no way to read a note's text.

**Finding about notifications:** the `resources/list_changed` notification travels on an in-memory bus. It works under `npm run dev` (one Worker copy), but once deployed a listener and a create can land on different copies, so it is not reliable. Durable Objects (step 11) are the usual fix.

## Client testing

The deployed server does serve both: a `prompts/list` call to the live URL returns `summarize_notes` with its optional `tag`, and the Inspector lists the `note://{id}` resources.

- **Claude (claude.ai / Desktop):** the connector's tools work, but neither the notes (resources) nor `summarize_notes` (prompt) appeared in the **+** menu or under `/`, even after reconnecting the connector and with a note saved. So the summary was done by asking in plain words: Claude called `list_notes` with tag `call` (limit 50), then `get_note` for the Karachi Foods note, the same steps the prompt describes (`claude.png`).
- **ChatGPT:** no menu for resources or prompts. Asked the same question in plain words, it used the step 3 connector, found the one `call` note and wrote customers, open follow-ups and an action checklist (`chatgpt.png`). It added suggested actions (such as "review pricing") that are not in the note, but said clearly they were suggestions, not confirmed commitments.
- **MCP Inspector (v2.13.0):** connected to the live server and showed both. Resources: 1 URI ("Account note") and 1 template; reading `note://note_3aa77dce8aef` returned the note as `text/markdown` (`inspector-resource.png`). Prompts: `summarize_notes` with tag `call` returned one user message with the list_notes / get_note steps (`inspector-prompt.png`).
- **Screenshots:** `claude.png`, `claude-tools.png`, `chatgpt.png`, `chatgpt-summary.png`, `inspector-resource.png`, `inspector-prompt.png` (browser bars cropped off).
- **Empty at first:** step 3 has its own KV namespace, so it started with no notes; earlier notes were in step 2's store.

## Practice questions

Practice: 1 D, 2 A, 3 B, 4 C, 5 D, 6 A, 7 B, 8 C, 9 D, 10 B. Score 10 out of 10.

## Reflection

- **What I learned:** I have learned concepts of tools vs resources vs prompts.
- **What was hard and how I got past it:** No notes found for screenshot. I created a note with create_note in the Inspector Tools tab.
- **What I will learn next on my own:** Working of MCP apps.

## Prompts vs skills

`summarize_notes` is an MCP prompt with an optional `tag`. It tells the model to call `list_notes` and `get_note` (or read the `note://{id}` resource) and reply with customers, open follow-ups and next actions.

Why prompts are rarely used today, and how a skill over MCP (step 10) differs, in my words:

- **Who picks it:** User picks prompt.
- **When it loads:** Skill loads only when needed.
- **Across clients:** Works everywhere.
