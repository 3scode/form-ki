import { drizzle } from "drizzle-orm/postgres-js";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";
import { resolveDatabaseUrl } from "./url";

export type Database = PostgresJsDatabase<typeof schema>;

/**
 * ponytail: Proxy sebagai lazy init supaya build tanpa DATABASE_URL tetap
 * lolos (module tidak throw saat import), koneksi baru dibuat pada query
 * pertama. Ganti ke init langsung kalau build-time DB access jadi kebutuhan.
 */
const globalForDb = globalThis as unknown as { db?: Database };

function createDb(): Database {
  return drizzle(postgres(resolveDatabaseUrl(), { onnotice: () => {} }), { schema });
}

export const db: Database = new Proxy({} as Database, {
  get(_target, prop, receiver) {
    globalForDb.db ??= createDb();
    return Reflect.get(globalForDb.db, prop, receiver);
  },
});
