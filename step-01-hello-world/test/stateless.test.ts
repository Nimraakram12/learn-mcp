import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

// Since the 2026-07-28 spec there is no handshake: every request carries its own
// envelope in _meta, and repeats its method in the Mcp-Method header.
function callGreet(id: number, name: string): Promise<Response> {
  return SELF.fetch("http://example.com/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
      "Mcp-Method": "tools/call",
      "Mcp-Name": "greet",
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
        name: "greet",
        arguments: { name },
      },
    }),
  });
}

/** Read a JSON-RPC reply, whether the server answered as plain JSON or as one SSE event. */
async function readReply(res: Response): Promise<any> {
  // any: the reply is untyped JSON from the wire; the assertions below check its shape.
  const text = await res.text();
  if (text.trimStart().startsWith("{")) return JSON.parse(text);
  const data = text.split("\n").find((line) => line.startsWith("data:"));
  if (!data) throw new Error(`No JSON-RPC reply in: ${text}`);
  return JSON.parse(data.slice("data:".length));
}

describe("stateless server", () => {
  it("answers 20 concurrent greet calls, each with its own name", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `Customer-${i + 1}`);

    // Fire all 20 at once, so any shared state between requests would show up as a mix-up.
    const replies = await Promise.all(names.map((name, i) => callGreet(i + 1, name).then(readReply)));

    replies.forEach((reply, i) => {
      expect(reply.error).toBeUndefined();
      expect(reply.id).toBe(i + 1);
      expect(reply.result.structuredContent.greeting).toBe(`Hello, ${names[i]}! Welcome to Stockroom.`);
    });
  });
});
