import { redirect } from "next/navigation";
import { LearnerShell } from "@/components/layout/LearnerShell";
import { getUserProgressStore } from "@/lib/assessment/attempt.queries";
import { getDashboardCatalog } from "@/lib/assessment/catalog.queries";
import { getCurrentLearner } from "@/lib/auth/learner-auth";
import { LearnerSessionProvider } from "@/lib/client/learner-session";

export default async function LearnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const learner = await getCurrentLearner();
  if (!learner) {
    redirect("/login?expired=1");
  }

  const [catalog, progress] = await Promise.all([
    getDashboardCatalog(),
    getUserProgressStore(learner.id),
  ]);
  const initialNowIso = new Date().toISOString();

  return (
    <LearnerSessionProvider user={learner} initialProgress={progress}>
      <LearnerShell catalog={catalog} initialNowIso={initialNowIso}>
        {children}
      </LearnerShell>
    </LearnerSessionProvider>
  );
}
