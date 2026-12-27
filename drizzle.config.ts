import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/banco/tabelas.ts",
  out: "./src/banco/migracoes",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
