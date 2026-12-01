import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/index.ts"],
      // Le plan demande au moins 80 % du code testé : en dessous, le test échoue.
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
