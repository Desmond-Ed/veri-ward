import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import postgres from "postgres";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

dotenv.config({ path: path.join(repoRoot, ".env") });

export async function runMigrations(): Promise<void> {
  const migratorUrl = process.env.DATABASE_MIGRATOR_URL;
  if (!migratorUrl) {
    throw new Error("DATABASE_MIGRATOR_URL is required to run migrations");
  }

  const sql = postgres(migratorUrl, { max: 1 });

  try {
    await sql`
      CREATE TABLE IF NOT EXISTS _veriward_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `;

    const migrationsDir = path.resolve(__dirname, "../migrations");
    const files = (await readdir(migrationsDir))
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const existing = await sql<{ filename: string }[]>`
        SELECT filename FROM _veriward_migrations WHERE filename = ${file}
      `;
      if (existing.length > 0) {
        console.log(`[migrate] skipping already applied: ${file}`);
        continue;
      }

      const ddl = await readFile(path.join(migrationsDir, file), "utf8");
      await sql.begin(async (tx) => {
        await tx.unsafe(ddl);
        await tx.unsafe(
          "INSERT INTO _veriward_migrations (filename) VALUES ($1)",
          [file]
        );
      });
      console.log(`[migrate] applied: ${file}`);
    }

    const roles = await sql<
      { rolname: string; rolsuper: boolean; rolbypassrls: boolean }[]
    >`
      SELECT rolname, rolsuper, rolbypassrls
      FROM pg_roles
      WHERE rolname = 'veriward_app'
    `;
    const appRole = roles[0];
    if (!appRole) {
      throw new Error("Role veriward_app was not created by migrations");
    }
    if (appRole.rolsuper || appRole.rolbypassrls) {
      throw new Error(
        `Security invariant violated: veriward_app has rolsuper=${appRole.rolsuper}, rolbypassrls=${appRole.rolbypassrls}`
      );
    }

    console.log(
      "[migrate] verified veriward_app role: rolsuper=false, rolbypassrls=false"
    );
  } finally {
    await sql.end();
  }
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  runMigrations().catch((err: unknown) => {
    console.error("[migrate] failed:", err);
    process.exit(1);
  });
}
