# Step 00: Readiness check notes

## Tool versions

| Tool | Version |
| --- | --- |
| Node.js | v24.21.0 |
| npm | 11.19.0 |
| git | 2.55.0.windows.5 |
| Wrangler (`npx wrangler --version`) | 4.170.0 |

## Checks

| Check | Passed? | What I read |
| --- | --- | --- |
| 1. Git and GitHub | _pending_ | |
| 2. The terminal | ✅ Yes (first try) | Nothing needed. All four tools print a version; `$env:STOCKROOM_ENV` lives only in the PowerShell process that set it, so a new window doesn't have it |
| 3. Reading TypeScript | ✅ Yes (first try) | Nothing needed. 2.5 fails Zod's `int()` so no request is sent; `await` waits for fetch's Promise; a 404 makes `res.ok` false |
| 4. HTTP, JSON and APIs | ✅ Yes (first try) | Nothing needed. Status 200 OK; `content-type: application/json; charset=utf-8`; `default_branch` is `main`; a missing repo gives 404 Not Found |
| 5. SQL basics | ✅ Yes (first try) | Nothing needed. One row, Karachi Foods 500; WHERE drops the 50 order before GROUP BY; `orders.customer_id` (foreign key) references `customers.id` (primary key) |
| 6. Keeping secrets safe | ✅ Yes (first try) | Nothing needed. `.gitignore` blocks `.dev.vars` and `.dev.vars.*` but allows `.dev.vars.example`; locally from `.dev.vars`, in production via `npx wrangler secret put NEON_URL`; a leaked key is rotated first, because a public fork may already have been copied |
| 7. Working with Claude in a Claude project | ✅ Yes (first try, Code tab fallback) | Nothing needed. Claude planned before acting and made no commits; checked its access and switched the session to manual mode; `/build-mcp-server` answered "remote server over Streamable HTTP" without editing files |

## Reflection

- **What I learned:** I learned how to work with Git, terminal commands, TypeScript, HTTP requests, JSON, APIs, SQL, and environment variables. I also understood how to handle secrets safely and how Claude works with files, terminal commands, permissions, and MCP server development.
- **What was hard and how I got past it:** Understanding SQL joins was the only challenging part for me. I practised the examples and reviewed how tables are connected using primary and foreign keys until I understood how joins work.
- **What I will learn next on my own:** I will continue improving my TypeScript skills, explore MCP architecture and remote servers, learn Cloudflare Workers, and practise building and testing MCP tools. I also want to strengthen my understanding of authentication, API integration, and deployment.
