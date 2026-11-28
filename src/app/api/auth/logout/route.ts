import { NextResponse } from "next/server";
import { clearLearnerSessionCookie } from "@/lib/auth/learner-auth";

export async function POST() {
  await clearLearnerSessionCookie();
  return NextResponse.json({ ok: true });
}
