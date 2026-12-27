import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

/** Apaga e recria o banco de testes. Recusa qualquer banco cujo nome não termine em _teste. */
export default async function preparar() {
  const url = process.env.BANCO_TESTE ?? "postgres://croki:croki@localhost:5432/croki_teste";
  if (!new URL(url).pathname.endsWith("_teste")) throw new Error("O banco de testes precisa terminar em _teste.");
  const pool = new Pool({ connectionString: url });
  await pool.query("drop schema if exists drizzle cascade; drop schema public cascade; create schema public;");
  await migrate(drizzle(pool), { migrationsFolder: "src/banco/migracoes" });
  await pool.end();
}
