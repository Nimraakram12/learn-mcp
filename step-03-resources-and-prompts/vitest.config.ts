import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Run the tests inside the real Workers runtime (workerd), using our wrangler config.
export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      // The plugin's bundled workerd (1.10.4) supports dates only up to 2026-12-03, a few
      // days behind wrangler.jsonc, so tests run on that date while deploys keep today's.
      // Still after 2026-08-04, so Node.js compatibility stays on. Remove when it catches up.
      miniflare: { compatibilityDate: "2026-12-03" },
    }),
  ],
});
