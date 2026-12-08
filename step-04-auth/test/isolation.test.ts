import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { newUser, rpc, tokenFor, type TestUser } from "./helpers";

async function call(user: { token: string }, name: string, args: Record<string, unknown> = {}): Promise<any> {
  // any: the reply is untyped JSON from the wire; each test checks the shape it needs.
  const reply = await rpc("tools/call", { name, arguments: args }, user.token);
  expect(reply.error).toBeUndefined();
  return reply.result;
}

/** Adds `user` to `company` with a role, the way an accepted invitation would. */
async function addMember(user: TestUser, orgId: string, role: "admin" | "member") {
  await env.AUTH_DB.prepare("INSERT INTO member (id, organizationId, userId, role, createdAt) VALUES (?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), orgId, user.userId, role, new Date().toISOString())
    .run();
  return { ...user, orgId, token: await tokenFor(user.userId, orgId) };
}

describe("each user sees only their own notes", () => {
  it("keeps another user away from a note, even with its exact ID", async () => {
    const alice = await newUser();
    const bob = await newUser();
    const created = await call(alice, "create_note", { title: "Alice: secret deal", body: "Only Alice may see this", tag: "call" });
    const id = created.structuredContent.note.id;

    expect((await call(bob, "get_note", { id })).isError).toBe(true);
    expect((await call(bob, "list_notes", {})).structuredContent.notes).toHaveLength(0);
    expect((await call(bob, "list_notes", { tag: "call" })).structuredContent.notes).toHaveLength(0);
    expect((await rpc("resources/read", { uri: `note://${id}` }, bob.token)).error).toBeDefined();
    expect((await rpc("resources/list", {}, bob.token)).result.resources).toHaveLength(0);

    // Bob can't delete it either, and Alice still has it.
    expect((await call(bob, "delete_note", { id })).isError).toBe(true);
    expect((await call(alice, "get_note", { id })).structuredContent.note.body).toBe("Only Alice may see this");
  });

  it("keeps two people in the same company apart too", async () => {
    const alice = await newUser();
    const bob = await addMember(await newUser(), alice.orgId, "member");
    const created = await call(alice, "create_note", { title: "Alice's own note", body: "Mine" });

    expect((await call(bob, "get_note", { id: created.structuredContent.note.id })).isError).toBe(true);
    expect((await call(bob, "list_notes", {})).structuredContent.notes).toHaveLength(0);
  });

  it("stores every key under org:<orgId>:user:<userId>:", async () => {
    const alice = await newUser();
    await call(alice, "create_note", { title: "Prefix check", body: "x", tag: "meeting" });
    const { keys } = await env.NOTES.list({ prefix: `org:${alice.orgId}:user:${alice.userId}:` });
    expect(keys.map((k) => k.name.split(":").slice(4, 5)[0]).sort()).toEqual(["note", "tag"]);
  });
});

describe("list_company_members is for admins only", () => {
  it("lists the company's people and roles for an admin", async () => {
    const alice = await newUser();
    await addMember(await newUser(), alice.orgId, "member");
    const result = await call(alice, "list_company_members");
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent.members.map((m: any) => m.role).sort()).toEqual(["admin", "member"]);
  });

  it("refuses a member with a clear 403-style error", async () => {
    const alice = await newUser();
    const bob = await addMember(await newUser(), alice.orgId, "member");
    const result = await call(bob, "list_company_members");
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("403");
  });

  it("refuses an admin who was demoted, on their very next call", async () => {
    const alice = await newUser();
    expect((await call(alice, "list_company_members")).isError).toBeUndefined();
    await env.AUTH_DB.prepare("UPDATE member SET role = 'member' WHERE userId = ?").bind(alice.userId).run();
    expect((await call(alice, "list_company_members")).isError).toBe(true);
  });

  it("never shows another company's members", async () => {
    const alice = await newUser();
    const carol = await newUser();
    const result = await call(alice, "list_company_members");
    expect(JSON.stringify(result.structuredContent)).not.toContain(carol.userId);
    expect(result.structuredContent.members).toHaveLength(1);
  });
});
