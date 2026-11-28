import { cache } from "react";
import { cookies } from "next/headers";
import { databasePool } from "@/lib/db/pool";
import type { LearnerUser } from "@/types/auth";
import {
  hashPassword,
  LEARNER_COOKIE_NAME,
  LEARNER_SESSION_MAX_AGE,
  normalizeUsername,
  sanitizeProfileInput,
  signLearnerSessionToken,
  verifyLearnerSessionToken,
  verifyPasswordHash,
} from "./crypto";

interface UserRow {
  id: number;
  username: string;
  password_hash: string;
  display_name: string;
  role_title: string;
  session_version: number;
}

function mapUserRow(row: Omit<UserRow, "password_hash">): LearnerUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    roleTitle: row.role_title,
    sessionVersion: row.session_version,
  };
}

export function getSessionSecret(): string {
  const secret =
    process.env.SESSION_SECRET ||
    process.env.ADMIN_PASSWORD ||
    process.env.DATABASE_URL ||
    (process.env.NODE_ENV !== "production" ? "dev-local-learner-secret" : "");
  if (!secret) {
    throw new Error("SESSION_SECRET belum dikonfigurasi");
  }
  return secret;
}

export async function setLearnerSessionCookie(user: LearnerUser): Promise<void> {
  const exp = Math.floor(Date.now() / 1000) + LEARNER_SESSION_MAX_AGE;
  const token = signLearnerSessionToken(
    { userId: user.id, sessionVersion: user.sessionVersion, exp },
    getSessionSecret(),
  );
  const cookieStore = await cookies();
  cookieStore.set(LEARNER_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: LEARNER_SESSION_MAX_AGE,
  });
}

export async function clearLearnerSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(LEARNER_COOKIE_NAME);
}

export const getCurrentLearner = cache(async function queryCurrentLearner(): Promise<LearnerUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(LEARNER_COOKIE_NAME)?.value;
  if (!rawToken) {
    return null;
  }
  let secret: string;
  try {
    secret = getSessionSecret();
  } catch {
    return null;
  }
  const verified = verifyLearnerSessionToken(rawToken, secret);
  if (!verified) {
    return null;
  }

  try {
    const res = await databasePool.query<Omit<UserRow, "password_hash">>(
      `SELECT id, username, display_name, role_title, session_version
       FROM users
       WHERE id = $1`,
      [verified.userId],
    );
    const row = res.rows[0];
    if (!row || row.session_version !== verified.sessionVersion) {
      return null;
    }
    return mapUserRow(row);
  } catch (error) {
    if (typeof error === "object" && error !== null && (error as { code?: unknown }).code === "42P01") {
      return null;
    }
    throw error;
  }
});

export async function registerLearner(input: {
  username: string;
  password: string;
  displayName?: unknown;
  roleTitle?: unknown;
}): Promise<{ ok: true; user: LearnerUser } | { ok: false; status: number; error: string }> {
  const username = normalizeUsername(input.username);
  const profile = sanitizeProfileInput(
    { displayName: input.displayName, roleTitle: input.roleTitle },
    username,
  );
  const passwordHash = hashPassword(input.password);

  try {
    const res = await databasePool.query<Omit<UserRow, "password_hash">>(
      `INSERT INTO users (username, password_hash, display_name, role_title)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, display_name, role_title, session_version`,
      [username, passwordHash, profile.displayName, profile.roleTitle],
    );
    return { ok: true, user: mapUserRow(res.rows[0]) };
  } catch (error) {
    if (typeof error === "object" && error !== null && (error as { code?: unknown }).code === "23505") {
      return {
        ok: false,
        status: 409,
        error: "Username sudah digunakan. Silakan pilih username lain.",
      };
    }
    throw error;
  }
}

const DUMMY_PASSWORD_HASH = `scrypt$${"00".repeat(16)}${"00".repeat(64)}`;

export async function authenticateLearner(
  usernameRaw: string,
  password: string,
): Promise<LearnerUser | null> {
  const username = normalizeUsername(usernameRaw);
  const res = await databasePool.query<UserRow>(
    `SELECT id, username, password_hash, display_name, role_title, session_version
     FROM users
     WHERE username = $1`,
    [username],
  );
  const row = res.rows[0];
  if (!row) {
    verifyPasswordHash(password, DUMMY_PASSWORD_HASH);
    return null;
  }
  if (!verifyPasswordHash(password, row.password_hash)) {
    return null;
  }
  return mapUserRow(row);
}

export async function updateLearnerProfile(
  userId: number,
  input: { displayName?: unknown; roleTitle?: unknown },
): Promise<LearnerUser | null> {
  const profile = sanitizeProfileInput(input);
  const res = await databasePool.query<Omit<UserRow, "password_hash">>(
    `UPDATE users
     SET display_name = $1, role_title = $2
     WHERE id = $3
     RETURNING id, username, display_name, role_title, session_version`,
    [profile.displayName, profile.roleTitle, userId],
  );
  const row = res.rows[0];
  return row ? mapUserRow(row) : null;
}
