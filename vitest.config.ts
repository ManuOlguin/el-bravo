import { defineConfig } from "vitest/config";
import path from "node:path";

const alias = { "@": path.resolve(__dirname) };

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
          exclude: ["**/*.int.test.ts", "node_modules/**"],
          environment: "node",
        },
      },
      {
        resolve: { alias },
        test: {
          name: "integration",
          include: ["src/**/*.int.test.ts", "tests/**/*.int.test.ts", "scripts/**/*.int.test.ts"],
          environment: "node",
          globalSetup: ["tests/setup/global-setup.ts"],
          setupFiles: ["tests/setup/env.ts"],
          // Un solo worker: los archivos comparten la DB de test y corren en serie.
          pool: "forks",
          maxWorkers: 1,
          // Vitest exige otro grupo si un proyecto cambia `maxWorkers`: corre después de los unitarios.
          sequence: { groupOrder: 1 },
          testTimeout: 20000,
        },
      },
    ],
  },
});
