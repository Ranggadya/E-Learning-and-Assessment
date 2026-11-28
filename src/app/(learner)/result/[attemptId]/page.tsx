import { notFound, redirect } from "next/navigation";
import { ResultReviewClient } from "@/components/result/ResultReviewClient";
import { getAttemptResult } from "@/lib/assessment/attempt.queries";
import { getDashboardCatalog } from "@/lib/assessment/catalog.queries";
import { getCurrentLearner } from "@/lib/auth/learner-auth";
import { parsePgInt4Id } from "@/lib/format";

export const dynamic = "force-dynamic";

interface ResultPageProps {
  params: Promise<{ attemptId: string }>;
}

export default async function ResultPage({ params }: ResultPageProps) {
  const { attemptId: attemptIdParam } = await params;
  const attemptId = parsePgInt4Id(attemptIdParam);
  if (attemptId === null) {
    notFound();
  }

  const learner = await getCurrentLearner();
  if (!learner) {
    redirect(`/login?next=${encodeURIComponent(`/result/${attemptId}`)}`);
  }

  const [result, catalog] = await Promise.all([
    getAttemptResult(attemptId, learner.id),
    getDashboardCatalog(),
  ]);
  if (!result) {
    notFound();
  }

  const company = catalog.find((c) => c.slug === result.companySlug);
  const pkg = company?.packages.find((p) => p.slug === result.packageSlug);
  const packageSubtests =
    pkg?.subtests
      .filter((s) => s.questionCount > 0)
      .map((s) => ({ id: s.id, name: s.name })) ?? [];

  return <ResultReviewClient result={result} packageSubtests={packageSubtests} />;
}
