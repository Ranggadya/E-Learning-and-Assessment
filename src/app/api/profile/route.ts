import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getCurrentLearner, updateLearnerProfile } from "@/lib/auth/learner-auth";

export async function PATCH(request: Request) {
  const learner = await getCurrentLearner();
  if (!learner) {
    return NextResponse.json({ error: "Sesi login tidak ditemukan." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    displayName?: unknown;
    roleTitle?: unknown;
  } | null;

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Payload profil tidak valid." }, { status: 400 });
  }

  const updated = await updateLearnerProfile(learner.id, {
    displayName: body.displayName,
    roleTitle: body.roleTitle,
  });

  if (!updated) {
    return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
  }

  revalidatePath("/", "layout");
  return NextResponse.json({ user: updated });
}
