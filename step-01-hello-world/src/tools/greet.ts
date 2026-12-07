import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

// One Zod schema per shape: it gives the TypeScript type, the runtime check
// and the JSON Schema the model sees.
const GreetInput = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .describe("The name of the person to greet, for example \"Ayesha\"."),
});

const GreetOutput = z.object({
  greeting: z.string().describe("The full greeting text."),
});

export function registerGreet(server: McpServer): void {
  server.registerTool(
    "greet",
    {
      title: "Greet someone",
      // The description is a prompt for the model: say what it does and when to use it.
      description:
        "Return a short, friendly greeting for one person by name. Use this when the user asks you to greet or say hello to someone.",
      inputSchema: GreetInput,
      outputSchema: GreetOutput,
      // Read-only and harmless: it changes nothing and calls nothing outside the server.
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ name }) => {
      const result = { greeting: `Hello, ${name}! Welcome to Stockroom.` };
      return {
        content: [{ type: "text", text: result.greeting }],
        structuredContent: result,
      };
    },
  );
}
