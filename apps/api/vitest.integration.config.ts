import { defineConfig } from "vitest/config";

// Tests d'intégration : ils démarrent un vrai PostgreSQL dans Docker (Testcontainers).
export default defineConfig({
  test: {
    include: ["test/**/*.integration.test.ts"],
    testTimeout: 120_000,
    hookTimeout: 180_000,
  },
});
