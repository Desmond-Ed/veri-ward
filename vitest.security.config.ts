import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "apps/web/src"),
    },
  },
  test: {
    include: ["tests/security/**/*.spec.ts"],
    testTimeout: 30000,
    fileParallelism: false,
  },
});
