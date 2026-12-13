import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { schema } from "./schema";

export type AppDb = PostgresJsDatabase<typeof schema>;
export type AppDbTransaction = Parameters<Parameters<AppDb["transaction"]>[0]>[0];

let cachedSql: postgres.Sql | null = null;
let cachedDb: AppDb | null = null;

/**
 * Returns the runtime Drizzle client connected strictly via DATABASE_APP_URL
 * (least-privilege `veriward_app` role: NOSUPERUSER, NOBYPASSRLS).
 * Never uses DATABASE_MIGRATOR_URL.
 */
export function getAppDb(): AppDb {
  if (cachedDb) {
    return cachedDb;
  }

  const appUrl = process.env.DATABASE_APP_URL;
  if (!appUrl) {
    throw new Error("DATABASE_APP_URL is required for runtime database access");
  }

  cachedSql = postgres(appUrl, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false,
  });
  cachedDb = drizzle(cachedSql, { schema });
  return cachedDb;
}

export async function closeAppDb(): Promise<void> {
  if (cachedSql) {
    await cachedSql.end();
    cachedSql = null;
    cachedDb = null;
  }
}
