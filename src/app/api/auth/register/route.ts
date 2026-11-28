import { NextResponse } from "next/server";
import {
  checkAuthRateLimit,
  extractRequestClientIp,
  validateCredentialsInput,
} from "@/lib/auth/crypto";
import { registerLearner, setLearnerSessionCookie } from "@/lib/auth/learner-auth";

export async function POST(request: Request) {
  const rate = checkAuthRateLimit(extractRequestClientIp(request));
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan pendaftaran. Coba lagi sebentar." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    username?: unknown;
    password?: unknown;
    displayName?: unknown;
    roleTitle?: unknown;
  } | null;

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Payload pendaftaran tidak valid." }, { status: 400 });
  }

  const creds = validateCredentialsInput(body);
  if (!creds.ok) {
    return NextResponse.json({ error: creds.error }, { status: 400 });
  }

  const created = await registerLearner({
    username: creds.username,
    password: creds.password,
    displayName: body.displayName,
    roleTitle: body.roleTitle,
  });

  if (!created.ok) {
    return NextResponse.json({ error: created.error }, { status: created.status });
  }

  await setLearnerSessionCookie(created.user);
  return NextResponse.json({ user: created.user }, { status: 201 });
}
