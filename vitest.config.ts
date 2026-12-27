import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  test: {
    globalSetup: "./testes/preparar.ts",
    fileParallelism: false,
    env: {
      CROKI_URL: "http://localhost:3000",
      DATABASE_URL: process.env.BANCO_TESTE ?? "postgres://croki:croki@localhost:5432/croki_teste",
      BETTER_AUTH_SECRET: "segredo-usado-somente-nos-testes-0123456789",
    },
  },
});
