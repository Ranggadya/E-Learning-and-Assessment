import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { toLearnerProgressKey } from "@/lib/auth/crypto";
import { getCurrentLearner } from "@/lib/auth/learner-auth";
import { upsertLessonProgress } from "@/lib/belajar/belajar.queries";
import { parsePgInt4Id } from "@/lib/format";
import type { LessonProgressStatus } from "@/types/belajar";

export async function POST(request: Request) {
  const learner = await getCurrentLearner();
  if (!learner) {
    return NextResponse.json({ error: "Sesi login tidak ditemukan." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    lessonId?: unknown;
    status?: unknown;
  } | null;

  const lessonId = body ? parsePgInt4Id(body.lessonId) : null;
  const status = body?.status;
  if (lessonId === null || (status !== "started" && status !== "done")) {
    return NextResponse.json({ error: "Parameter progres tidak valid." }, { status: 400 });
  }

  const ok = await upsertLessonProgress({
    userKey: toLearnerProgressKey(learner.id),
    lessonId,
    status: status as LessonProgressStatus,
  });
  if (!ok) {
    return NextResponse.json({ error: "Pelajaran tidak ditemukan." }, { status: 404 });
  }

  revalidatePath("/belajar", "layout");
  return NextResponse.json({ ok: true, status });
}
