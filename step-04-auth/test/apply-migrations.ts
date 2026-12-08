import { applyD1Migrations, env } from "cloudflare:test";

// Create Better Auth's tables in the test's local D1 before the tests run.
// Already-applied migrations are skipped, so running this for every test file is safe.
declare module "cloudflare:test" {
  interface ProvidedEnv extends Env {
    TEST_MIGRATIONS: D1Migration[];
  }
}

await applyD1Migrations(env.AUTH_DB, env.TEST_MIGRATIONS);
