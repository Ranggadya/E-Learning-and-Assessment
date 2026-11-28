import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MateriOverviewClient } from "@/components/materi/MateriOverviewClient";
import { toLearnerProgressKey } from "@/lib/auth/crypto";
import { getCurrentLearner } from "@/lib/auth/learner-auth";
import { getEnglishProgressOverview } from "@/lib/english/queries";

export const metadata: Metadata = {
  title: "Materi Bahasa Inggris",
};

export default async function MateriPage() {
  const learner = await getCurrentLearner();
  if (!learner) {
    redirect("/login?next=/materi");
  }
  const initialOverview = await getEnglishProgressOverview(toLearnerProgressKey(learner.id));

  return <MateriOverviewClient initialOverview={initialOverview} />;
}
