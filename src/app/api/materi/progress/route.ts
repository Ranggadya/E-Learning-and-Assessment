import { NextResponse } from "next/server";
import { toLearnerProgressKey } from "@/lib/auth/crypto";
import { getCurrentLearner } from "@/lib/auth/learner-auth";
import { getEnglishProgressOverview } from "@/lib/english/queries";

export async function GET() {
  const learner = await getCurrentLearner();
  if (!learner) {
    return NextResponse.json({ error: "Sesi login tidak ditemukan." }, { status: 401 });
  }
  const overview = await getEnglishProgressOverview(toLearnerProgressKey(learner.id));
  return NextResponse.json({ overview });
}
