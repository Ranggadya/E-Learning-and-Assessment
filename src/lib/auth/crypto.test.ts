import assert from "node:assert/strict";
import test from "node:test";
import {
  checkAuthRateLimit,
  evaluateLearnerProxy,
  hashPassword,
  normalizeUsername,
  sanitizeNextPath,
  sanitizeProfileInput,
  signLearnerSessionToken,
  toLearnerProgressKey,
  validateCredentialsInput,
  verifyLearnerSessionToken,
  verifyPasswordHash,
} from "./crypto";

test("normalizeUsername dan validateCredentialsInput menormalisasi huruf kecil dan menolak format buruk", () => {
  assert.equal(normalizeUsername("  Karis.Dev_01 "), "karis.dev_01");
  const valid = validateCredentialsInput({ username: " Karis_01 ", password: "secret123" });
  assert.deepEqual(valid, { ok: true, username: "karis_01", password: "secret123" });
  assert.equal(validateCredentialsInput({ username: "ab", password: "secret123" }).ok, false);
  assert.equal(validateCredentialsInput({ username: "bad space", password: "secret123" }).ok, false);
  assert.equal(validateCredentialsInput({ username: "karis_01", password: "12345" }).ok, false);
});

test("hashPassword dan verifyPasswordHash memverifikasi scrypt secara akurat", () => {
  const hash = hashPassword("Passw0rd!Mantap");
  assert.match(hash, /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
  assert.equal(verifyPasswordHash("Passw0rd!Mantap", hash), true);
  assert.equal(verifyPasswordHash("Passw0rd!Salah", hash), false);
  assert.equal(verifyPasswordHash("Passw0rd!Mantap", "corrupt"), false);
});

test("signLearnerSessionToken dan verifyLearnerSessionToken menolak manipulasi payload dan token kedaluwarsa", () => {
  const secret = "test-secret-key";
  const token = signLearnerSessionToken({ userId: 42, sessionVersion: 1, exp: 2_000_000 }, secret);
  assert.deepEqual(verifyLearnerSessionToken(token, secret, 1_900_000), {
    userId: 42,
    sessionVersion: 1,
    exp: 2_000_000,
  });
  assert.equal(verifyLearnerSessionToken(token, secret, 2_000_001), null);
  const tampered = token.replace(/^42\./, "43.");
  assert.equal(verifyLearnerSessionToken(tampered, secret, 1_900_000), null);
  assert.equal(verifyLearnerSessionToken(token, "wrong-secret", 1_900_000), null);
});

test("sanitizeNextPath dan sanitizeProfileInput memblokir open redirect dan menjepit panjang profil", () => {
  assert.equal(sanitizeNextPath("/c/astra/paket-1?tab=1"), "/c/astra/paket-1?tab=1");
  assert.equal(sanitizeNextPath("//evil.com"), "/");
  assert.equal(sanitizeNextPath("/\\evil.com"), "/");
  assert.equal(sanitizeNextPath("https://evil.com"), "/");
  assert.equal(sanitizeNextPath("/login"), "/");

  assert.deepEqual(sanitizeProfileInput({ displayName: "  Rangga  ", roleTitle: "" }, "rangga"), {
    displayName: "Rangga",
    roleTitle: "Persiapan Seleksi Kerja",
  });
});

test("toLearnerProgressKey dan checkAuthRateLimit menghasilkan key valid serta membatasi percobaan per IP", () => {
  assert.equal(toLearnerProgressKey(7), "learner_u_000007");
  const ip = "198.51.100.9";
  for (let i = 0; i < 10; i += 1) {
    assert.equal(checkAuthRateLimit(ip, 1000).allowed, true);
  }
  assert.equal(checkAuthRateLimit(ip, 1000).allowed, false);
  assert.equal(checkAuthRateLimit(ip, 62_000).allowed, true);
});

test("evaluateLearnerProxy mewajibkan sesi pada rute peserta dan melewatkan /admin, /api, serta aset statis", () => {
  const secret = "proxy-secret";
  const validToken = signLearnerSessionToken(
    { userId: 10, sessionVersion: 1, exp: 5_000_000 },
    secret,
  );

  assert.deepEqual(evaluateLearnerProxy("/c/astra", "?page=2", undefined, secret, 4_000_000), {
    action: "redirect",
    destination: "/login?next=%2Fc%2Fastra%3Fpage%3D2",
  });
  assert.deepEqual(evaluateLearnerProxy("/c/astra", "", validToken, secret, 4_000_000), {
    action: "next",
  });
  assert.deepEqual(evaluateLearnerProxy("/login", "?next=%2Friwayat", validToken, secret, 4_000_000), {
    action: "redirect",
    destination: "/riwayat",
  });
  assert.deepEqual(evaluateLearnerProxy("/admin/import", "", undefined, secret, 4_000_000), {
    action: "next",
  });
  assert.deepEqual(evaluateLearnerProxy("/api/attempts", "", undefined, secret, 4_000_000), {
    action: "next",
  });
  assert.deepEqual(evaluateLearnerProxy("/images/belajar/system-design-2/01.png", "", undefined, secret, 4_000_000), {
    action: "next",
  });
});
