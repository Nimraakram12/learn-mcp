import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Run the tests inside the real Workers runtime (workerd), using our wrangler config.
export default defineConfig(async () => {
  // The same SQL files `wrangler d1 migrations apply` uses, read here (in Node) and applied
  // to the test's local D1 by test/apply-migrations.ts before any test runs.
  const migrations = await readD1Migrations("./migrations");

  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          // The plugin's bundled workerd (1.10.4) supports dates only up to 2026-12-03, a few
          // days behind wrangler.jsonc, so tests run on that date while deploys keep today's.
          // Still after 2026-08-04, so Node.js compatibility stays on. Remove when it catches up.
          compatibilityDate: "2026-12-03",
          // Test-only values: a throwaway secret and the local address. Never a real secret.
          bindings: {
            BETTER_AUTH_SECRET: "test-only-secret-not-used-anywhere-else-0123456789",
            BETTER_AUTH_URL: "http://localhost:8787",
            TEST_MIGRATIONS: migrations,
          },
        },
      }),
    ],
    test: { setupFiles: ["./test/apply-migrations.ts"] },
  };
});
