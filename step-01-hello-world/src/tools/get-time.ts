import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const GetTimeInput = z.object({
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .optional()
    .describe("An IANA time zone name, for example \"Asia/Karachi\" or \"America/New_York\". Leave it out for UTC."),
});

const GetTimeOutput = z.object({
  timezone: z.string().describe("The IANA time zone used."),
  iso: z.string().describe("The current instant in ISO 8601 format (UTC)."),
  local: z.string().describe("The current date and time in that time zone, readable by people."),
});

/** True if the runtime knows this IANA time zone name. */
function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function registerGetTime(server: McpServer): void {
  server.registerTool(
    "get_time",
    {
      title: "Get the current time",
      description:
        "Return the current date and time, in UTC or in a given IANA time zone. Use this when the user asks what time or date it is somewhere.",
      inputSchema: GetTimeInput,
      outputSchema: GetTimeOutput,
      // Read-only, but not idempotent: the answer changes every second.
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ timezone }) => {
      const timeZone = timezone ?? "UTC";

      // A clear, recoverable error the model can act on, instead of a crash.
      if (!isValidTimeZone(timeZone)) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `"${timeZone}" is not a known IANA time zone. Try a name like "Asia/Karachi" or "Europe/London", or leave timezone out for UTC.`,
            },
          ],
        };
      }

      const now = new Date();
      const result = {
        timezone: timeZone,
        iso: now.toISOString(),
        local: new Intl.DateTimeFormat("en-GB", { timeZone, dateStyle: "full", timeStyle: "long" }).format(now),
      };
      return {
        content: [{ type: "text", text: `It is ${result.local} (${timeZone}).` }],
        structuredContent: result,
      };
    },
  );
}
