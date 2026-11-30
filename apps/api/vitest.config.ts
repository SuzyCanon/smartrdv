import { defineConfig } from "vitest/config";

// Tests unitaires : rapides, sans base de données ni réseau.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    coverage: {
      // Le plan exige 80 % de code testé pour la réservation et les frais.
      include: ["src/reservation/domaine/**/*.ts"],
      exclude: ["**/*.test.ts"],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
