**Live MCP URL:** https://learn-mcp-step-01.nimra-akram.workers.dev/mcp

# Step 01 notes: Hello World

A minimal remote MCP server on Cloudflare Workers with two read-only tools, `greet` and `get_time`, served over Streamable HTTP at `/mcp` with no auth yet.

## How it is built

- `src/index.ts` creates the MCP handler **once** with `createMcpHandler` (from `agents/mcp/server`) and exports a `fetch` that passes every request to it.
- `src/server.ts` is the **factory**: for every request it builds a new `McpServer` (MCP SDK v2) and registers the tools. Nothing about a request lives in module scope, so any copy of the Worker can answer any request.
- `src/tools/` holds one file per tool, each with a Zod 4 input and output schema, a description written for the model, and annotations (both are read-only).

## Run it locally

```powershell
cd step-01-hello-world
npm install
npm run dev
```

The server listens on `http://localhost:8787/mcp`. To inspect it, run `npx @modelcontextprotocol/inspector` in another terminal, choose **Streamable HTTP**, enter that URL and click **Connect**.

Since the 2026-07-28 spec there is no handshake, so a raw request (for example with `curl.exe`) needs:

- the headers `MCP-Protocol-Version: 2026-07-28` and `Mcp-Method: tools/call` (plus `Mcp-Name: greet` for a tool call), and
- a `_meta` object in `params` with `io.modelcontextprotocol/protocolVersion` and `io.modelcontextprotocol/clientCapabilities`.

Real clients (Claude, ChatGPT, the Inspector) add these for you.

## Test it

```powershell
npm test
npm run typecheck
```

`test/stateless.test.ts` sends 20 concurrent `greet` calls inside the Workers runtime and checks that each reply carries its own name.

- Tests run with `@cloudflare/vitest-plugin` and Vitest 4. (Vitest 4 was pinned for the old `@cloudflare/vitest-pool-workers`, which has been renamed; the new plugin also accepts Vitest 5, so upgrading is an option in a later step.)
- The plugin's bundled runtime supports compatibility dates only up to 2026-12-03, so `vitest.config.ts` runs tests on that date while deploys keep `wrangler.jsonc`'s 2026-12-07. Remove the override when the plugin catches up.
- `npm run typecheck` checks `src/` only; Vitest runs the test file.

## Deploy it

```powershell
npx wrangler login
npm run deploy
```

The Worker is `learn-mcp-step-01` on the `nimra-akram.workers.dev` subdomain. A new subdomain's HTTPS certificate took a few minutes to become ready after the first deploy. To remove it later: `npx wrangler delete`.

## Connect it

- **Claude (claude.ai and Desktop):** Settings → Connectors → Add custom connector → paste the `/mcp` URL (step 1 of 2), then name it (step 2). No OAuth.
- **ChatGPT:** Settings → Apps → Advanced settings → Developer mode → Create. Set **Authentication** to **No authentication**: with OAuth selected it fails with "Couldn't discover OAuth settings", because this server has no sign-in until step 4.

Screenshots: `claude.png` and `chatgpt.png` in this folder.

## Reflection

- **What I learned:** I learned how the handler and per-request server work.
- **What was hard and how I got past it:** The workers.dev subdomain prompt during my first deploy. I entered the Worker name `learn-mcp-step-01` and it was rejected as unavailable. I learned that the subdomain belongs to my whole Cloudflare account and is chosen once, while the Worker name comes from `wrangler.jsonc`, so I chose `nimra-akram` and the deploy finished.
- **What I will learn next on my own:** How `createMcpHandler` works inside, Zod schemas, and the MCP spec's changelog.
