import { defineConfig } from "vitest/config";

// Against the compiled dist and prudent_test. Turbo runs this after the
// database package's own tests, because both rebuild the same database.
export default defineConfig({
  test: {
    // Loaded by Node itself, not transformed by Vite, so a test and the app
    // share one copy of each module and its injection tokens.
    server: { deps: { external: [/\/dist\//] } },
    include: ["test/**/*.int-test.ts"],
    globalSetup: ["test/global-setup.ts"],
    fileParallelism: false,
  },
});
