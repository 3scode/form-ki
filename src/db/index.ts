import { drizzle } from "drizzle-orm/postgres-js";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

/**
 * ponytail: Proxy sebagai lazy init supaya build tanpa DATABASE_URL tetap
 * lolos (module tidak throw saat import), koneksi baru dibuat pada query
 * pertama. Ganti ke init langsung kalau build-time DB access jadi kebutuhan.
 */
const globalForDb = globalThis as unknown as { db?: Database };

function createDb(): Database {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL belum diisi. Salin .env.example ke .env lalu isi DATABASE_URL.",
    );
  }
  return drizzle(postgres(databaseUrl, { onnotice: () => {} }), { schema });
}

export const db: Database = new Proxy({} as Database, {
  get(_target, prop, receiver) {
    globalForDb.db ??= createDb();
    return Reflect.get(globalForDb.db, prop, receiver);
  },
});
