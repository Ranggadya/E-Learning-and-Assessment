import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { toLearnerProgressKey } from "@/lib/auth/crypto";
import { getCurrentLearner } from "@/lib/auth/learner-auth";
import { parseEnglishQuizProgressPayload } from "@/lib/english/logic";
import { recordEnglishQuizProgress } from "@/lib/english/queries";

export async function POST(request: Request) {
  const learner = await getCurrentLearner();
  if (!learner) {
    return NextResponse.json({ error: "Sesi login tidak ditemukan." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON tidak valid" }, { status: 400 });
  }

  const results = parseEnglishQuizProgressPayload(body);
  if (!results) {
    return NextResponse.json({ error: "Payload progres kuis tidak valid" }, { status: 400 });
  }

  const result = await recordEnglishQuizProgress(toLearnerProgressKey(learner.id), results);
  revalidatePath("/materi");
  return NextResponse.json(result);
}
