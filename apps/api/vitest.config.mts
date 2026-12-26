import { defineConfig } from "vitest/config";

// The tests load the compiled dist, the code that ships, so Nest's decorators
// and Nestia's transforms are exactly as in production.
export default defineConfig({
  test: {
    // Loaded by Node itself, not transformed by Vite, so a test and the app
    // share one copy of each module and its injection tokens.
    server: { deps: { external: [/\/dist\//] } },
    include: ["test/**/*.spec.ts"],
  },
});
