import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

import * as schema from "./schema";
import { resolveDatabaseUrl } from "./url";

const sql = postgres(resolveDatabaseUrl(), { max: 1, onnotice: () => {} });
const db = drizzle(sql, { schema });

try {
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("Migrasi selesai.");
  process.exit(0);
} catch (error) {
  console.error("Migrasi gagal:", error);
  process.exit(1);
} finally {
  await sql.end();
}
