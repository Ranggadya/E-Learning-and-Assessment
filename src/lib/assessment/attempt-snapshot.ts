import type {
  LocalAttemptRecord,
  LocalProgressStore,
  QuestionOption,
  ReviewItem,
  SubmitAttemptInput,
  SubtestProgress,
} from "@/types/assessment";

export interface SnapshotQuestionRow {
  id: number;
  order_index: number;
  prompt: string;
  image_svg: string | null;
  options: QuestionOption[];
  correct_option: string;
  explanation: string | null;
  steps: string[] | null;
  wrong_notes: string[] | null;
  quick_tip: string | null;
}

export interface UserAttemptSummaryRow {
  attempt_id: number;
  subtest_id: number;
  subtest_name: string;
  company_slug: string;
  company_name: string;
  package_slug: string;
  package_name: string;
  score: number | null;
  total_questions: number | null;
  finished_at: Date | string | null;
}

export function buildReviewSnapshot(
  questions: SnapshotQuestionRow[],
  submittedAnswers: SubmitAttemptInput["answers"],
): ReviewItem[] {
  const answerByQuestionId = new Map<number, string | null>();
  for (const item of submittedAnswers) {
    answerByQuestionId.set(item.questionId, item.selectedOption);
  }

  return questions.map((q) => {
    const rawSelected = answerByQuestionId.get(q.id) ?? null;
    const isValidOption =
      rawSelected !== null && q.options.some((opt) => opt.key === rawSelected);
    const selectedOption = isValidOption ? rawSelected : null;
    return {
      questionId: q.id,
      orderIndex: q.order_index,
      prompt: q.prompt,
      imageSvg: q.image_svg,
      options: q.options,
      selectedOption,
      correctOption: q.correct_option,
      isCorrect: selectedOption !== null && selectedOption === q.correct_option,
      explanation: q.explanation,
      steps: q.steps,
      wrongNotes: q.wrong_notes,
      quickTip: q.quick_tip,
    };
  });
}

export function resolveReviewItems(
  snapshot: unknown,
  fallbackRows: ReviewItem[],
): ReviewItem[] {
  if (Array.isArray(snapshot) && snapshot.length > 0) {
    return snapshot as ReviewItem[];
  }
  return fallbackRows;
}

function toIsoString(val: Date | string | null): string {
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (typeof val === "string" && val.length > 0) {
    return val;
  }
  return new Date(0).toISOString();
}

// Rows diharapkan sudah terurut dari yang paling baru selesai (finished_at DESC, attempt_id DESC).
export function aggregateProgressFromAttempts(
  rows: UserAttemptSummaryRow[],
  recentLimit = 100,
): LocalProgressStore {
  const bySubtestId: Record<string, SubtestProgress> = {};
  const recentAttempts: LocalAttemptRecord[] = [];

  for (const row of rows) {
    const score = row.score ?? 0;
    const totalQuestions = row.total_questions ?? 0;
    const completedAt = toIsoString(row.finished_at);
    const key = String(row.subtest_id);

    const existing = bySubtestId[key];
    if (!existing) {
      bySubtestId[key] = {
        bestScore: score,
        lastScore: score,
        totalQuestions,
        lastAttemptId: row.attempt_id,
        attemptsCount: 1,
        lastCompletedAt: completedAt,
      };
    } else {
      existing.bestScore = Math.max(existing.bestScore, score);
      existing.attemptsCount += 1;
    }

    if (recentAttempts.length < recentLimit) {
      recentAttempts.push({
        attemptId: row.attempt_id,
        subtestId: row.subtest_id,
        subtestName: row.subtest_name,
        companySlug: row.company_slug,
        companyName: row.company_name,
        packageSlug: row.package_slug,
        packageName: row.package_name,
        score,
        totalQuestions,
        completedAt,
      });
    }
  }

  return { bySubtestId, recentAttempts };
}
