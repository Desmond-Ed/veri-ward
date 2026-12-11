import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

const ALLOWED_RUNTIME_ENV_KEYS = new Set([
  "DATABASE_APP_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "NEXT_PUBLIC_APP_URL",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "VERIWARD_DEMO_MODE",
]);

// Load monorepo root .env in local development so apps/web inherits runtime env vars only.
function loadRootEnv(): void {
  const rootEnvPath = path.resolve(process.cwd(), "../../.env");
  if (!fs.existsSync(rootEnvPath)) return;
  const content = fs.readFileSync(rootEnvPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    if (!ALLOWED_RUNTIME_ENV_KEYS.has(key) || process.env[key] !== undefined) {
      continue;
    }
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    process.env[key] = val;
  }
}

loadRootEnv();

const nextConfig: NextConfig = {
  transpilePackages: ["@veriward/rbac", "@veriward/db"],
};

export default nextConfig;
