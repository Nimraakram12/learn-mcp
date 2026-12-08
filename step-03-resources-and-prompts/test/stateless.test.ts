import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

let nextId = 1;

// Since the 2026-07-28 spec there is no handshake: every request carries its own
// envelope in _meta, and repeats its method (and tool name) in headers.
async function callTool(name: string, args: Record<string, unknown>): Promise<any> {
  // any: the reply is untyped JSON from the wire; the assertions below check its shape.
  const id = nextId++;
  const res = await SELF.fetch("http://example.com/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
      "Mcp-Method": "tools/call",
      "Mcp-Name": name,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: {
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientCapabilities": {},
          "io.modelcontextprotocol/clientInfo": { name: "vitest", version: "1.0.0" },
        },
        name,
        arguments: args,
      },
    }),
  });
  const text = await res.text();
  const json = text.trimStart().startsWith("{")
    ? text
    : (text.split("\n").find((l) => l.startsWith("data:")) ?? "").slice("data:".length);
  const reply = JSON.parse(json);
  expect(reply.id).toBe(id);
  expect(reply.error).toBeUndefined();
  return reply.result;
}

async function listTools(): Promise<any[]> {
  const res = await SELF.fetch("http://example.com/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
      "Mcp-Method": "tools/list",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: nextId++,
      method: "tools/list",
      params: {
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
  return (await res.json<any>()).result.tools;
}

// Any other MCP method (resources/list, resources/read, ...). Returns the whole reply,
// so a test can check either result or error.
async function rpc(method: string, params: Record<string, unknown> = {}): Promise<any> {
  const res = await SELF.fetch("http://example.com/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
      "Mcp-Method": method,
      // resources/read repeats its URI in Mcp-Name, as tools/call repeats the tool name.
      ...(typeof params.uri === "string" ? { "Mcp-Name": params.uri } : {}),
      ...(typeof params.name === "string" ? { "Mcp-Name": params.name } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: nextId++,
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
  return res.json<any>();
}

describe("note resources", () => {
  it("lists a new note as note://{id} and reads it back as markdown", async () => {
    const created = await callTool("create_note", { title: "Multan Mills: visit", body: "Wants samples", tag: "general" });
    const id = created.structuredContent.note.id;

    const list = await rpc("resources/list");
    expect(list.result.resources.map((r: any) => r.uri)).toContain(`note://${id}`);

    const read = await rpc("resources/read", { uri: `note://${id}` });
    const doc = read.result.contents[0];
    expect(doc.mimeType).toBe("text/markdown");
    expect(doc.text).toContain("# Multan Mills: visit");
    expect(doc.text).toContain("Wants samples");
  });

  it("answers a missing or malformed note URI with a not-found error", async () => {
    for (const uri of ["note://note_000000000000", "note://123"]) {
      const reply = await rpc("resources/read", { uri });
      expect(reply.result).toBeUndefined();
      expect(reply.error.message).toContain("list_notes");
    }
  });
});

describe("summarize_notes prompt", () => {
  it("is listed with an optional tag argument", async () => {
    const list = await rpc("prompts/list");
    const prompt = list.result.prompts.find((p: any) => p.name === "summarize_notes");
    expect(prompt.arguments).toEqual([expect.objectContaining({ name: "tag", required: false })]);
  });

  it("tells the model to use the notes tools, with and without a tag", async () => {
    const all = await rpc("prompts/get", { name: "summarize_notes", arguments: {} });
    expect(all.result.messages[0].content.text).toContain("list_notes");

    const calls = await rpc("prompts/get", { name: "summarize_notes", arguments: { tag: "call" } });
    expect(calls.result.messages[0].content.text).toContain('tag "call"');
  });

  it("rejects a tag outside the list", async () => {
    const reply = await rpc("prompts/get", { name: "summarize_notes", arguments: { tag: "urgent" } });
    expect(reply.error).toBeDefined();
  });
});

describe("stateless notes server", () => {
  it("saves 20 notes concurrently and reads each one back from KV, not memory", async () => {
    const titles = Array.from({ length: 20 }, (_, i) => `Customer-${i + 1}: follow up`);

    // Each create may run on a fresh server; only KV connects a create to the later read.
    const created = await Promise.all(
      titles.map((title) => callTool("create_note", { title, body: `Body for ${title}`, tag: "follow_up" })),
    );
    const ids: string[] = created.map((r) => r.structuredContent.note.id);
    expect(new Set(ids).size).toBe(20);

    const read = await Promise.all(ids.map((id) => callTool("get_note", { id })));
    read.forEach((r, i) => expect(r.structuredContent.note.body).toBe(`Body for ${titles[i]}`));
  });

  it("finds a tagged note even when many other notes exist, as summaries without text", async () => {
    // 25 other notes fill more than one page, so filtering a single page would miss the meeting.
    await Promise.all(
      Array.from({ length: 25 }, (_, i) => callTool("create_note", { title: `Other ${i}`, body: "x", tag: "call" })),
    );
    const meeting = await callTool("create_note", { title: "Lahore Traders: meeting", body: "Met Sara", tag: "meeting" });

    const result = await callTool("list_notes", { tag: "meeting", limit: 5 });
    const notes = result.structuredContent.notes;
    expect(notes.map((n: any) => n.id)).toContain(meeting.structuredContent.note.id);
    expect(notes.every((n: any) => n.tag === "meeting" && !("body" in n))).toBe(true);

    // Deleting the note removes it from the tag index too.
    await callTool("delete_note", { id: meeting.structuredContent.note.id });
    const after = await callTool("list_notes", { tag: "meeting" });
    expect(after.structuredContent.notes).toHaveLength(0);
  });

  it("deletes a note, and a second delete is an error", async () => {
    const created = await callTool("create_note", { title: "Temp", body: "Delete me" });
    const id = created.structuredContent.note.id;

    expect((await callTool("delete_note", { id })).structuredContent).toEqual({ id, deleted: true });
    expect((await callTool("delete_note", { id })).isError).toBe(true);
  });

  it("marks reads read-only and delete_note destructive", async () => {
    const byName = Object.fromEntries((await listTools()).map((t) => [t.name, t.annotations]));
    expect(byName.list_notes.readOnlyHint).toBe(true);
    expect(byName.get_note.readOnlyHint).toBe(true);
    expect(byName.create_note).toMatchObject({ readOnlyHint: false, destructiveHint: false });
    expect(byName.delete_note).toMatchObject({ readOnlyHint: false, destructiveHint: true });
  });

  it("rejects a malformed note ID before touching KV, and says what an ID looks like", async () => {
    const result = await callTool("get_note", { id: "123" });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("note_3f9a1c0b7d2e");
  });

  it("rejects a tag outside the enum", async () => {
    const result = await callTool("create_note", { title: "X", body: "Y", tag: "urgent" });
    expect(result.isError).toBe(true);
  });

  it("answers a missing note with a next step, not a crash", async () => {
    const result = await callTool("get_note", { id: "note_000000000000" });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("list_notes");
  });
});
