/**
 * Only for Better Auth's schema CLI, which runs in Node, outside the Workers runtime:
 *   npm run auth:generate   (writes the full schema to auth-schema.sql)
 * Compare it with migrations/ and add any new tables as the next numbered migration file;
 * never write into migrations/ directly, because wrangler applies every file there.
 * It loads the same config as the Worker, with placeholder values, because generating
 * the schema only needs to know which plugins are on.
 *
 * `emptyD1` stands in for a brand-new D1 database: it has D1's shape (so Better Auth
 * writes SQLite for D1) and answers every query with "nothing here", so the CLI
 * generates every table from scratch. It never touches a real database.
 */
import { createAuth } from "./src/auth/create-auth";

const emptyStatement = {
  bind: () => emptyStatement,
  all: async () => ({ results: [], success: true, meta: {} }),
  run: async () => ({ results: [], success: true, meta: {} }),
  first: async () => null,
  raw: async () => [],
};
const emptyD1 = {
  prepare: () => emptyStatement,
  batch: async () => [],
  exec: async () => ({ count: 0, duration: 0 }),
} as unknown as D1Database; // unknown: a hand-made stand-in, not a real D1Database

export const auth = createAuth({
  baseUrl: "http://localhost:8787",
  secret: "schema-generation-only-not-a-real-secret",
  db: emptyD1,
});
