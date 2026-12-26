import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.int-spec.ts"],
    globalSetup: ["test/global-setup.ts"],
    fileParallelism: false,
  },
});
