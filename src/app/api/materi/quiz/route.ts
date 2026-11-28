import { NextResponse } from "next/server";
import { getCurrentLearner } from "@/lib/auth/learner-auth";
import { generateEnglishQuiz } from "@/lib/english/queries";

export async function GET(request: Request) {
  const learner = await getCurrentLearner();
  if (!learner) {
    return NextResponse.json({ error: "Sesi login diperlukan." }, { status: 401 });
  }

  const url = new URL(request.url);
  const cefr = url.searchParams.get("cefr") ?? undefined;
  const questions = await generateEnglishQuiz({ cefr, count: 10 });
  return NextResponse.json({ questions });
}
