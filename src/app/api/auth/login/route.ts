import { NextResponse } from "next/server";
import {
  checkAuthRateLimit,
  extractRequestClientIp,
  validateCredentialsInput,
} from "@/lib/auth/crypto";
import { authenticateLearner, setLearnerSessionCookie } from "@/lib/auth/learner-auth";

export async function POST(request: Request) {
  const rate = checkAuthRateLimit(extractRequestClientIp(request));
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan masuk. Coba lagi sebentar." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    username?: unknown;
    password?: unknown;
  } | null;

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Payload login tidak valid." }, { status: 400 });
  }

  const creds = validateCredentialsInput(body);
  if (!creds.ok) {
    return NextResponse.json({ error: "Username atau password tidak sesuai." }, { status: 401 });
  }

  const user = await authenticateLearner(creds.username, creds.password);
  if (!user) {
    return NextResponse.json({ error: "Username atau password tidak sesuai." }, { status: 401 });
  }

  await setLearnerSessionCookie(user);
  return NextResponse.json({ user });
}
