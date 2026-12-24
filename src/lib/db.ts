import { Pool } from "pg";

// One pool per server process, kept across reloads during development.
const store = globalThis as unknown as { pool?: Pool };

export function db() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  return (store.pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 5 }));
}
