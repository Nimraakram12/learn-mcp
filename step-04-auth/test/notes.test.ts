import { beforeAll, describe, expect, it } from "vitest";
import { newUser, rpc as signedRpc, type TestUser } from "./helpers";

// Every request is now signed in: one test user (with their own company) for this file.
let user: TestUser;
beforeAll(async () => {
  user = await newUser();
});

async function callTool(name: string, args: Record<string, unknown>): Promise<any> {
  // any: the reply is untyped JSON from the wire; the assertions below check its shape.
  const reply = await signedRpc("tools/call", { name, arguments: args }, user.token);
  expect(reply.error).toBeUndefined();
  return reply.result;
}

async function listTools(): Promise<any[]> {
  return (await signedRpc("tools/list", {}, user.token)).result.tools;
}

async function rpc(method: string, params: Record<string, unknown> = {}): Promise<any> {
  return signedRpc(method, params, user.token);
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
