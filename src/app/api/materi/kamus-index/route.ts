import { NextResponse } from "next/server";
import { getCurrentLearner } from "@/lib/auth/learner-auth";
import { getAllCachedEnglishWords } from "@/lib/english/queries";

export async function GET() {
  const learner = await getCurrentLearner();
  if (!learner) {
    return NextResponse.json({ error: "Sesi login diperlukan." }, { status: 401 });
  }

  const words = await getAllCachedEnglishWords();
  return NextResponse.json(
    { words },
    {
      headers: {
        "Cache-Control": "private, max-age=300, stale-while-revalidate=3600",
      },
    },
  );
}
