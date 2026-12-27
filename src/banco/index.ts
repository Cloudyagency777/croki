import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { ambiente } from "../ambiente";
import * as tabelas from "./tabelas";

// Em desenvolvimento o Next recarrega os módulos; guardar o pool evita abrir conexões sem fim.
const global_ = globalThis as typeof globalThis & { pool?: Pool };
export const pool = (global_.pool ??= new Pool({ connectionString: ambiente.banco, max: 5 }));

export const banco = drizzle(pool, { schema: tabelas });
