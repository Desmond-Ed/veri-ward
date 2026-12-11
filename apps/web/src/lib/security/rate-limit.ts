import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";

const WINDOW_SECONDS = 15 * 60; // 15 minutes
const WINDOW_MS = WINDOW_SECONDS * 1000;
const MAX_IP_ATTEMPTS = 20;
const MAX_EMAIL_FAILURES = 5;

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

// Deterministic in-memory sliding-window fallback for local dev & CI
const inMemoryBuckets = new Map<string, number[]>();

export function resetInMemoryRateLimiter(): void {
  inMemoryBuckets.clear();
}

function getUpstashClient(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    return null;
  }
  return new Redis({ url, token });
}

function hashEmail(email: string): string {
  return createHash("sha256")
    .update(email.trim().toLowerCase(), "utf8")
    .digest("hex");
}

function ipKey(ip: string): string {
  return `rl:auth:ip:${ip}`;
}

function emailKey(email: string): string {
  return `rl:auth:email:${hashEmail(email)}`;
}

async function getBucketCountAndRetry(
  key: string,
  limit: number,
  nowMs: number
): Promise<RateLimitResult> {
  const redis = getUpstashClient();
  const windowStart = nowMs - WINDOW_MS;

  if (redis) {
    await redis.zremrangebyscore(key, 0, windowStart);
    const count = await redis.zcard(key);
    if (count >= limit) {
      const oldest = await redis.zrange<string[]>(key, 0, 0, {
        withScores: true,
      });
      const oldestScore = Number(oldest[1] ?? nowMs);
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldestScore + WINDOW_MS - nowMs) / 1000)
      );
      return { allowed: false, retryAfterSeconds };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  const timestamps = (inMemoryBuckets.get(key) ?? []).filter(
    (t) => t > windowStart
  );
  inMemoryBuckets.set(key, timestamps);

  if (timestamps.length >= limit) {
    const oldest = timestamps[0] ?? nowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + WINDOW_MS - nowMs) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

async function recordBucketHit(key: string, nowMs: number): Promise<void> {
  const redis = getUpstashClient();
  const windowStart = nowMs - WINDOW_MS;

  if (redis) {
    const member = `${nowMs}-${Math.random().toString(36).slice(2, 10)}`;
    await redis.zadd(key, { score: nowMs, member });
    await redis.zremrangebyscore(key, 0, windowStart);
    await redis.expire(key, WINDOW_SECONDS);
    return;
  }

  const timestamps = (inMemoryBuckets.get(key) ?? []).filter(
    (t) => t > windowStart
  );
  timestamps.push(nowMs);
  inMemoryBuckets.set(key, timestamps);
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "127.0.0.1";
}

export async function checkAuthRateLimit(
  ip: string,
  email: string
): Promise<RateLimitResult> {
  const nowMs = Date.now();
  const ipRes = await getBucketCountAndRetry(ipKey(ip), MAX_IP_ATTEMPTS, nowMs);
  if (!ipRes.allowed) {
    return ipRes;
  }
  return getBucketCountAndRetry(emailKey(email), MAX_EMAIL_FAILURES, nowMs);
}

export async function recordAuthIpAttempt(ip: string): Promise<void> {
  await recordBucketHit(ipKey(ip), Date.now());
}

export async function recordAuthEmailFailure(email: string): Promise<void> {
  await recordBucketHit(emailKey(email), Date.now());
}
