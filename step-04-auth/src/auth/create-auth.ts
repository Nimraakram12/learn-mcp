import { cimd } from "@better-auth/cimd";
import { mcp } from "@better-auth/mcp";
import { betterAuth } from "better-auth";
import { jwt, organization } from "better-auth/plugins";
import { fetchClientMetadataResource } from "./cimd-fetch";

export interface AuthSettings {
  /** Where the server lives, e.g. http://localhost:8787 or https://learn-mcp-step-04.<you>.workers.dev. */
  baseUrl: string;
  /** Signs cookies and the OAuth query. From .dev.vars locally, `wrangler secret put` when deployed. */
  secret: string;
  /** The D1 auth database. Undefined only when the schema CLI loads this file. */
  db: D1Database | undefined;
}

/**
 * Builds Better Auth: our sign-in server AND the OAuth server Claude and ChatGPT use.
 *
 * A function (not a module-level object) so the Worker passes its env, and the
 * schema CLI (auth.cli.ts) can load the same config outside the Workers runtime.
 * Better Auth holds no user data itself: users, sessions, companies and OAuth
 * clients live in D1.
 */
export function createAuth({ baseUrl, secret, db }: AuthSettings) {
  // The MCP endpoint. Tokens are minted for this exact URL (their audience), and only it accepts them.
  const mcpResource = `${baseUrl}/mcp`;

  /** The first company a user joined, from the members table (undefined if none). */
  const firstOrgId = async (userId: string): Promise<string | undefined> => {
    // db is always set in the Worker; only the schema CLI leaves it undefined, and it never runs hooks.
    const row = await db!
      .prepare("SELECT organizationId FROM member WHERE userId = ? ORDER BY createdAt LIMIT 1")
      .bind(userId)
      .first<{ organizationId: string }>();
    return row?.organizationId;
  };

  const auth = betterAuth({
  // The public address of this Worker; used for redirects, cookies and the token issuer.
  baseURL: baseUrl,
  secret,
  // Better Auth talks to D1 directly; nothing else goes in this database.
  database: db,

  // Rate limiting: Better Auth turns it on only when NODE_ENV is "production", which Workers
  // doesn't set, so it must be on explicitly. Counts live in D1 so every Worker copy shares them
  // (memory would be per copy and easy to bypass). Sign-in and sign-up get a tighter limit.
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
    },
  },

  // Sign in with email and password: built in, no third-party accounts or secrets.
  emailAndPassword: { enabled: true, minPasswordLength: 10 },

  databaseHooks: {
    user: {
      create: {
        // A first sign-up creates the user's personal company, with them as its admin,
        // so every user belongs to a tenant from the start.
        after: async (user) => {
          await auth.api.createOrganization({
            body: {
              name: `${user.name || user.email}'s company`,
              slug: `personal-${user.id.toLowerCase()}`,
              userId: user.id,
            },
          });
        },
      },
    },
    session: {
      create: {
        // Every new session starts in a company: the first one the user belongs to.
        // That active company is what the OAuth consent (and so the token) is tied to.
        before: async (session) => {
          return { data: { ...session, activeOrganizationId: (await firstOrgId(session.userId)) ?? null } };
        },
      },
    },
  },

  plugins: [
    // Companies (organizations), members and roles. The creator of a company is its admin;
    // everyone invited later is a member unless an admin promotes them.
    organization({ creatorRole: "admin" }),

    // Signs access tokens as JWTs and publishes the public keys (/api/auth/jwks) used to check them.
    // The /token route and set-auth-jwt header are for a different use (session JWTs), so they're off.
    jwt({ disableSettingJwtHeader: true }),

    // The OAuth server for MCP: discovery metadata, /oauth2/authorize, /oauth2/token, and tokens
    // bound to MCP_RESOURCE. Don't add oauthProvider() as well: mcp() already is one.
    mcp({
      resource: mcpResource,
      loginPage: "/sign-in",
      consentPage: "/consent",
      // Only allow the scopes MCP clients need: OpenID identity plus refresh tokens.
      scopes: ["openid", "profile", "email", "offline_access"],
      // Rotated refresh tokens can't be replayed, even within a short window.
      refreshTokenReuseInterval: 0,

      // Dynamic Client Registration: deprecated in the 2026-07-28 spec but still allowed, so it
      // stays on only as a fallback for older clients. Claude and ChatGPT use CIMD instead.
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
      clientRegistrationDefaultScopes: ["openid", "profile", "email", "offline_access"],
      clientRegistrationDefaultApplicationType: "infer",

      // Tie each consent to the company that was active when the user approved it.
      postLogin: {
        page: "/consent",
        // The session's active company, or else the user's first company from the members table.
        // The fallback matters on sign-up: that session is created before the personal company
        // exists, so it starts with no active company. Throwing (never returning undefined) means
        // a token without a company can't be issued.
        consentReferenceId: async ({ user, session }) => {
          const active = session.activeOrganizationId as string | null | undefined;
          if (active) return active;
          const orgId = await firstOrgId(user.id);
          if (!orgId) throw new Error("This account belongs to no company yet, so it can't connect.");
          return orgId;
        },
        // Each user has one company in this step, so there's nothing to choose yet.
        shouldRedirect: () => false,
      },
      // Put that company in the token as org_id. Tools read the company ONLY from here.
      customAccessTokenClaims: ({ referenceId }) => (referenceId ? { org_id: referenceId } : {}),
    }),

    // Client ID Metadata Documents: a client's ID is the URL of its own description
    // (ChatGPT: https://chatgpt.com/oauth/client.json). Our Workers fetcher downloads it.
    cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
  ],
  });
  return auth;
}
