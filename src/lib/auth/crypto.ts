import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { LocalProfile } from "@/types/assessment";
import type { SignedSessionPayload } from "@/types/auth";

export const LEARNER_COOKIE_NAME = "learner_session";
export const LEARNER_SESSION_MAX_AGE = 60 * 60 * 24 * 365; // 365 hari

const USERNAME_PATTERN = /^[a-z0-9_.-]{3,32}$/;
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 128;
const MAX_DISPLAY_NAME_LENGTH = 40;
const MAX_ROLE_TITLE_LENGTH = 50;
const DEFAULT_DISPLAY_NAME = "Peserta Mandiri";
const DEFAULT_ROLE_TITLE = "Persiapan Seleksi Kerja";

const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 } as const;

export function normalizeUsername(raw: unknown): string {
  if (typeof raw !== "string") {
    return "";
  }
  return raw.trim().toLowerCase();
}

export function validateCredentialsInput(input: {
  username?: unknown;
  password?: unknown;
}): { ok: true; username: string; password: string } | { ok: false; error: string } {
  const username = normalizeUsername(input.username);
  if (!USERNAME_PATTERN.test(username)) {
    return {
      ok: false,
      error: "Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau strip).",
    };
  }
  if (typeof input.password !== "string") {
    return { ok: false, error: "Password wajib diisi." };
  }
  if (input.password.length < MIN_PASSWORD_LENGTH || input.password.length > MAX_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `Password harus ${MIN_PASSWORD_LENGTH}–${MAX_PASSWORD_LENGTH} karakter.`,
    };
  }
  return { ok: true, username, password: input.password };
}

function sanitizeTextField(value: unknown, maxLength: number, fallback: string): string {
  if (typeof value !== "string") {
    return fallback;
  }
  const trimmed = value.trim().slice(0, maxLength).trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

export function sanitizeProfileInput(
  input: { displayName?: unknown; roleTitle?: unknown } | null | undefined,
  fallbackDisplayName = DEFAULT_DISPLAY_NAME,
): LocalProfile {
  const safeFallbackName = sanitizeTextField(
    fallbackDisplayName,
    MAX_DISPLAY_NAME_LENGTH,
    DEFAULT_DISPLAY_NAME,
  );
  if (!input || typeof input !== "object") {
    return { displayName: safeFallbackName, roleTitle: DEFAULT_ROLE_TITLE };
  }
  return {
    displayName: sanitizeTextField(input.displayName, MAX_DISPLAY_NAME_LENGTH, safeFallbackName),
    roleTitle: sanitizeTextField(input.roleTitle, MAX_ROLE_TITLE_LENGTH, DEFAULT_ROLE_TITLE),
  };
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  if (typeof storedHash !== "string") {
    return false;
  }
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex || expectedHex.length !== SCRYPT_KEYLEN * 2) {
    return false;
  }
  try {
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (expectedBuf.length !== SCRYPT_KEYLEN) {
      return false;
    }
    const actualBuf = scryptSync(password, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS);
    return timingSafeEqual(actualBuf, expectedBuf);
  } catch {
    return false;
  }
}

function computeSessionHmac(body: string, secret: string): string {
  return createHmac("sha256", secret).update(`learner-session-v1:${body}`).digest("hex");
}

export function signLearnerSessionToken(payload: SignedSessionPayload, secret: string): string {
  const body = `${payload.userId}.${payload.sessionVersion}.${payload.exp}`;
  const sig = computeSessionHmac(body, secret);
  return `${body}.${sig}`;
}

export function verifyLearnerSessionToken(
  token: string | undefined | null,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000),
): SignedSessionPayload | null {
  if (!token || typeof token !== "string" || !secret) {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 4) {
    return null;
  }
  const [userIdRaw, versionRaw, expRaw, sigHex] = parts;
  const userId = Number(userIdRaw);
  const sessionVersion = Number(versionRaw);
  const exp = Number(expRaw);
  if (
    !Number.isInteger(userId) ||
    userId < 1 ||
    userId > 2_147_483_647 ||
    !Number.isInteger(sessionVersion) ||
    sessionVersion < 1 ||
    !Number.isInteger(exp) ||
    exp <= nowSec ||
    sigHex.length !== 64
  ) {
    return null;
  }

  const body = `${userIdRaw}.${versionRaw}.${expRaw}`;
  const expectedHex = computeSessionHmac(body, secret);
  try {
    const sigBuf = Buffer.from(sigHex, "hex");
    const expBuf = Buffer.from(expectedHex, "hex");
    if (sigBuf.length !== 32 || expBuf.length !== 32 || !timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
  } catch {
    return null;
  }

  return { userId, sessionVersion, exp };
}

export function sanitizeNextPath(raw: unknown): string {
  if (typeof raw !== "string") {
    return "/";
  }
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    return "/";
  }
  try {
    const parsed = new URL(trimmed, "https://app.local");
    if (parsed.origin !== "https://app.local" || /^\/login(?:$|[/?#])/.test(parsed.pathname)) {
      return "/";
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}

export function toLearnerProgressKey(userId: number): string {
  return `learner_u_${String(userId).padStart(6, "0")}`;
}

const AUTH_RATE_WINDOW_MS = 60_000;
const AUTH_MAX_ATTEMPTS = 10;
// shortcut: in-memory per-instance rate limit for auth endpoints, upgrade to shared Redis/DB bucket if distributed credential stuffing appears
const authRateByIp = new Map<string, { count: number; resetAt: number }>();
const loginFailuresByIp = new Map<string, { count: number; resetAt: number }>();

function pruneExpiredBuckets(
  store: Map<string, { count: number; resetAt: number }>,
  nowMs: number,
) {
  for (const [key, entry] of store) {
    if (entry.resetAt <= nowMs) {
      store.delete(key);
    }
  }
}

export function checkAuthRateLimit(
  ip: string,
  nowMs = Date.now(),
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  pruneExpiredBuckets(authRateByIp, nowMs);
  const existing = authRateByIp.get(ip);
  if (!existing) {
    authRateByIp.set(ip, { count: 1, resetAt: nowMs + AUTH_RATE_WINDOW_MS });
    return { allowed: true };
  }
  if (existing.count >= AUTH_MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
    };
  }
  existing.count += 1;
  return { allowed: true };
}

export function checkLoginRateLimit(
  ip: string,
  nowMs = Date.now(),
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  pruneExpiredBuckets(loginFailuresByIp, nowMs);
  const existing = loginFailuresByIp.get(ip);
  if (existing && existing.count >= AUTH_MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
    };
  }
  return { allowed: true };
}

export function recordLoginFailure(ip: string, nowMs = Date.now()): void {
  pruneExpiredBuckets(loginFailuresByIp, nowMs);
  const existing = loginFailuresByIp.get(ip);
  if (!existing) {
    loginFailuresByIp.set(ip, { count: 1, resetAt: nowMs + AUTH_RATE_WINDOW_MS });
    return;
  }
  existing.count += 1;
}

export function clearLoginFailures(ip: string): void {
  loginFailuresByIp.delete(ip);
}

export function extractRequestClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

const BYPASS_PREFIXES = ["/_next", "/api", "/admin", "/images"] as const;
const STATIC_FILE_EXT = /\.(?:ico|png|jpg|jpeg|svg|webp|gif|css|js|map|txt|xml|woff2?)$/i;

export function evaluateLearnerProxy(
  pathname: string,
  search: string,
  cookieValue: string | undefined,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000),
): { action: "next"; clearCookie?: true } | { action: "redirect"; destination: string } {
  if (
    BYPASS_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)) ||
    STATIC_FILE_EXT.test(pathname)
  ) {
    return { action: "next" };
  }

  if (pathname === "/login" || pathname.startsWith("/login/")) {
    const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
    if (params.get("expired") === "1" && cookieValue) {
      return { action: "next", clearCookie: true };
    }
    return { action: "next" };
  }

  const session = verifyLearnerSessionToken(cookieValue, secret, nowSec);

  if (!session) {
    const target = `${pathname}${search || ""}`;
    const destination =
      target === "/" ? "/login" : `/login?next=${encodeURIComponent(target)}`;
    return { action: "redirect", destination };
  }

  return { action: "next" };
}
