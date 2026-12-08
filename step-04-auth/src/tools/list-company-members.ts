import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { getCaller } from "../auth/caller";
import { toolError, withStore } from "./errors";

const MemberSchema = z.object({
  name: z.string().describe("The member's display name."),
  email: z.string().describe("The member's email address."),
  role: z.enum(["admin", "member"]).describe("What they may do in this company."),
  joinedAt: z.string().describe("When they joined the company (ISO 8601)."),
});
const ListMembersOutput = z.object({ members: z.array(MemberSchema) });

/** At most this many members are returned; plenty for this step's small companies. */
const MAX_MEMBERS = 100;

export function registerListCompanyMembers(server: McpServer): void {
  server.registerTool(
    "list_company_members",
    {
      title: "List company members (admins only)",
      description:
        "List the people in the user's own company with their roles. Only company admins may use this; for anyone else it returns a permission error. Use it when an admin asks who is in their team or company.",
      // No input: the company is always the caller's own, from their sign-in, never a parameter.
      inputSchema: z.object({}),
      outputSchema: ListMembersOutput,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (_args, ctx) => {
      const caller = getCaller(ctx);
      // The role was read from the database for this request, so a demotion counts immediately.
      if (caller.role !== "admin") {
        return toolError(
          "Permission denied (403): only company admins can list the company's members, and you are a member.",
          "Tell the user this needs an admin, and suggest they ask their company admin.",
        );
      }

      const rows = await withStore("read the company members", async () => {
        const { results } = await env.AUTH_DB.prepare(
          `SELECT u.name AS name, u.email AS email, m.role AS role, m.createdAt AS joinedAt
           FROM member m JOIN user u ON u.id = m.userId
           WHERE m.organizationId = ?
           ORDER BY m.createdAt
           LIMIT ?`,
        )
          .bind(caller.orgId, MAX_MEMBERS)
          .all<{ name: string; email: string; role: string; joinedAt: string | number }>();
        return results;
      });
      if (!rows.ok) return rows.error;

      const members = rows.value.map((r) => ({
        name: r.name,
        email: r.email,
        role: /\b(admin|owner)\b/.test(r.role) ? ("admin" as const) : ("member" as const),
        joinedAt: new Date(r.joinedAt).toISOString(),
      }));
      return {
        content: [{ type: "text", text: `${members.length} member(s) in your company.` }],
        structuredContent: { members },
      };
    },
  );
}
