/**
 * Resolusi koneksi database:
 * 1. DATABASE_URL (lokal / docker-compose)
 * 2. FORM_KI_DB_DATABASE_URL (managed database Levelrail, disuntik saat container start)
 */
export function resolveDatabaseUrl(): string {
  const databaseUrl =
    process.env.DATABASE_URL?.trim() ||
    process.env.FORM_KI_DB_DATABASE_URL?.trim();

  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL atau FORM_KI_DB_DATABASE_URL belum diisi. Salin .env.example ke .env untuk lokal, atau hubungkan database di Levelrail.",
    );
  }
  return databaseUrl;
}
