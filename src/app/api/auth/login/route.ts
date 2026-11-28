import { NextResponse } from "next/server";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  extractRequestClientIp,
  recordLoginFailure,
  validateCredentialsInput,
} from "@/lib/auth/crypto";
import { authenticateLearner, setLearnerSessionCookie } from "@/lib/auth/learner-auth";

export async function POST(request: Request) {
  const clientIp = extractRequestClientIp(request);
  const rate = checkLoginRateLimit(clientIp);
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
    recordLoginFailure(clientIp);
    return NextResponse.json({ error: "Payload login tidak valid." }, { status: 400 });
  }

  const creds = validateCredentialsInput(body);
  if (!creds.ok) {
    recordLoginFailure(clientIp);
    return NextResponse.json({ error: "Username atau password tidak sesuai." }, { status: 401 });
  }

  const user = await authenticateLearner(creds.username, creds.password);
  if (!user) {
    recordLoginFailure(clientIp);
    return NextResponse.json({ error: "Username atau password tidak sesuai." }, { status: 401 });
  }

  clearLoginFailures(clientIp);
  await setLearnerSessionCookie(user);
  return NextResponse.json({ user });
}
