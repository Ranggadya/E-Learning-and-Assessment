import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import {
  deleteUserAttempts,
  submitAttempt,
  submitNonQuizAttempt,
} from "@/lib/assessment/attempt.queries";
import {
  checkAttemptRateLimit,
  isValidNonQuizPayload,
  isValidQuizPayload,
} from "@/lib/assessment/scoring";
import { extractRequestClientIp } from "@/lib/auth/crypto";
import { getCurrentLearner } from "@/lib/auth/learner-auth";

export async function POST(request: Request) {
  const learner = await getCurrentLearner();
  if (!learner) {
    return NextResponse.json({ error: "Sesi login tidak ditemukan." }, { status: 401 });
  }

  const rateLimit = checkAttemptRateLimit(extractRequestClientIp(request));
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak pengiriman jawaban dalam waktu singkat. Coba lagi sebentar." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  const body: unknown = await request.json().catch(function onInvalidJson() {
    return null;
  });

  if (isValidQuizPayload(body)) {
    const attemptId = await submitAttempt(body, learner.id);
    if (attemptId === null) {
      return NextResponse.json(
        { error: "Subtes tidak ditemukan atau jenis tidak sesuai" },
        { status: 400 },
      );
    }
    revalidatePath("/", "layout");
    return NextResponse.json({ attemptId });
  }

  if (isValidNonQuizPayload(body)) {
    const attemptId = await submitNonQuizAttempt(body, learner.id);
    if (attemptId === null) {
      return NextResponse.json(
        { error: "Subtes tidak ditemukan atau jenis tidak sesuai" },
        { status: 400 },
      );
    }
    revalidatePath("/", "layout");
    return NextResponse.json({ attemptId });
  }

  return NextResponse.json({ error: "Payload tidak valid" }, { status: 400 });
}

export async function DELETE() {
  const learner = await getCurrentLearner();
  if (!learner) {
    return NextResponse.json({ error: "Sesi login tidak ditemukan." }, { status: 401 });
  }

  const deletedCount = await deleteUserAttempts(learner.id);
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, deletedCount });
}
