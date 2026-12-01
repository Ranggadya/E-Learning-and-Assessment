import assert from "node:assert/strict";
import test from "node:test";
import { isAdminConfigured, verifyPassword } from "./auth";

test("verifyPassword menerima ADMIN_PASSWORD dan ADMIN_PASSWORD_2", () => {
  const prev1 = process.env.ADMIN_PASSWORD;
  const prev2 = process.env.ADMIN_PASSWORD_2;
  try {
    delete process.env.ADMIN_PASSWORD;
    delete process.env.ADMIN_PASSWORD_2;
    assert.equal(isAdminConfigured(), false);
    assert.equal(verifyPassword("apapun"), false);

    process.env.ADMIN_PASSWORD = "pw-admin-1";
    process.env.ADMIN_PASSWORD_2 = "pw-admin-2";
    assert.equal(isAdminConfigured(), true);
    assert.equal(verifyPassword("pw-admin-1"), true);
    assert.equal(verifyPassword("pw-admin-2"), true);
    assert.equal(verifyPassword("salah"), false);
  } finally {
    if (prev1 === undefined) {
      delete process.env.ADMIN_PASSWORD;
    } else {
      process.env.ADMIN_PASSWORD = prev1;
    }
    if (prev2 === undefined) {
      delete process.env.ADMIN_PASSWORD_2;
    } else {
      process.env.ADMIN_PASSWORD_2 = prev2;
    }
  }
});
