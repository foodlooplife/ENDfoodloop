import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: false,
    include: ["src/**/*.test.ts"],
    exclude: [
      "**/node_modules/**",
      "src/lib/analytics.deletion.test.ts",
      "src/lib/article/generator.test.ts",
      "src/lib/article/safety.test.ts",
      "src/lib/health/score.test.ts",
      "src/lib/health/modelVersionChange.test.ts",
      "src/lib/scrub.test.ts",
      "src/lib/wrapped-determinism.test.ts",
    ],
    singleFork: true,
  },
});
