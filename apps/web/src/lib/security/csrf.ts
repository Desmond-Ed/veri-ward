const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

export function validateCsrfOrigin(req: Request): boolean {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
    return true;
  }

  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");

  // Non-browser API/test clients may omit Origin & Referer
  if (!origin && !referer) {
    return true;
  }

  const allowedOrigins = new Set<string>();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  try {
    allowedOrigins.add(new URL(appUrl).origin);
  } catch {
    // Ignore malformed env
  }

  try {
    allowedOrigins.add(new URL(req.url).origin);
  } catch {
    // Ignore relative URL
  }

  if (origin) {
    return allowedOrigins.has(origin);
  }

  if (referer) {
    try {
      return allowedOrigins.has(new URL(referer).origin);
    } catch {
      return false;
    }
  }

  return false;
}
