**Live MCP URL:** https://learn-mcp-step-04.nimra-akram.workers.dev/mcp

# Step 04 notes: Authorization with Better Auth and D1

The notes server from step 3, now behind OAuth sign-in. Every user belongs to a company with a role, and every note is private to its owner.

## How it fits together

- **Better Auth** runs inside the Worker as the OAuth server, with `mcp()` (from `@better-auth/mcp`), `cimd()` (Client ID Metadata Documents), `jwt()` (signs tokens, publishes keys) and `organization()` (companies and roles). Sign-in is email and password.
- **D1** (`learn-mcp-step-04-auth`, bound as `AUTH_DB`) holds auth data only: users, sessions, companies, members, OAuth clients, consents and tokens. Schema in `migrations/0001_better_auth.sql`, generated with `npm run auth:generate`.
- **`/mcp`** is wrapped in `requireMcpAuth`: no valid token (wrong signature, issuer, audience or expired) gets a 401 with `WWW-Authenticate: resource_metadata=…`, which is how Claude and ChatGPT find the sign-in.
- **The caller** (`src/auth/caller.ts`): user from the token's `sub`, company from its `org_id` (never from a tool argument), role read from the `member` table on every request. A removed member gets a 403 on their next call.
- **Notes** in Workers KV under `org:<orgId>:user:<userId>:note:<id>` (and a tag index under the same prefix).
- **`list_company_members`** is admin-only; a member gets a "Permission denied (403)" tool error.
- A first sign-up creates a personal company with the user as **admin**.
- **Client registration:** Claude and ChatGPT both use CIMD (Claude's client ID is `https://claude.ai/oauth/mcp-oauth-client-metadata`). Dynamic Client Registration stays on only as the fallback the spec allows.
- **Secrets:** `BETTER_AUTH_SECRET` is in `.dev.vars` locally (git-ignored) and set with `wrangler secret put` for the deployed Worker, a different value in each. `.dev.vars.example` has placeholders only.

## Run, test, deploy

```powershell
cd step-04-auth
npm install
npm run db:migrate:local   # auth tables in the local D1
npm run dev                # http://localhost:8787/mcp
npm test                   # 43 tests in the Workers runtime
npm run typecheck
npm run db:migrate:remote  # auth tables in the deployed D1
npm run deploy
```

Tests cover discovery metadata, 401 for missing, foreign, wrong-audience and expired tokens, 403 for a company the user isn't in, removal taking effect on the next call, one user unable to get, list, read or delete another's note (even with its exact ID, and even within the same company), the key prefix, and the admin-only tool (admin allowed, member refused, demoted admin refused at once).

## What I found

- **Bug found by testing in Claude:** the first sign-in connected but every call failed. The sign-up session was created before the personal company existed, so the consent and tokens carried no company and `/mcp` correctly refused them. Fixed by looking the company up in the `member` table at consent, and refusing to issue a token without one. My tests had missed it because they signed tokens by hand instead of going through the real flow.
- **Isolation across clients:** in Claude (my first account) `list_notes` showed the Karachi Foods note; in ChatGPT, signed in with a second account, the list was empty. Each account has its own company and only sees its own notes.
- **Both clients:** sign-in, `create_note`, `list_notes` and `list_company_members` worked in Claude and in ChatGPT.

Screenshots: `claude.png` (notes listed and company members), `claude-create.png` (saving a note), `chatgpt.png` (company members in ChatGPT, second account).

## Security review (prompt 8)

Checked and OK: token signature, issuer, audience, expiry and `azp`; company only from the token and role from the database on every call; redirect URIs fixed by registration; the CIMD fetcher refuses redirects and plain HTTP (a test per case); no secrets committed; cross-site sign-in gets 403; the sign-in page can't be framed or cached.

Fixed:
- **Rate limiting was off** (Better Auth only enables it when `NODE_ENV=production`). Now on, stored in D1 (`migrations/0002_rate_limit.sql`): sign-in 5 a minute, sign-up 3 a minute, others 100. A test checks the 6th wrong password gets 429.
- **The `resources/list_changed` broadcast reached every company.** Removed; per-user notifications wait for Durable Objects (step 11).
- **The CORS preflight to `/mcp` got 401.** `OPTIONS /mcp` now goes to the MCP handler; real calls still need a token.
- `npm run auth:generate` now writes to `auth-schema.sql`, outside `migrations/`.

Left as is: the consent page shows only the client ID (a readable URL for Claude and ChatGPT, a random code for a DCR client).

## Practice questions

My answers: 1B 2C 3D 4A 5B 6C 7A 8D 9C 10B. Score 9/10.
Missed question 10: the right answer is A. Enterprise-Managed Authorization lets the company's identity provider decide which employees connect; B still shows every employee a consent screen.

## Optional SSO (prompt 9)

Skipped. I planned it but didn't build it: it needs a test identity provider account (Okta or Microsoft Entra). Better Auth 1.7.30 has no support for ID-JAG (Enterprise-Managed Authorization) yet.

## Reflection

- **What I learned:** I learned OAuth sign-in and keeping companies apart
- **What was hard and how I got past it:** nothing was hard. One bug: Claude connected, but every call got 403 because the token had no company. Fixed by reading the company from the member table when consent is given, then redeploying and reconnecting.
- **What I will learn next on my own:** working with Neon databases
