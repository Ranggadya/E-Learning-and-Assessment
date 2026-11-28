import assert from "node:assert/strict";
import test from "node:test";
import {
  aggregateProgressFromAttempts,
  buildReviewSnapshot,
  resolveReviewItems,
} from "./attempt-snapshot";

test("buildReviewSnapshot dan resolveReviewItems menjaga pembahasan tetap utuh walau tabel answers/questions kosong", () => {
  const snapshot = buildReviewSnapshot(
    [
      {
        id: 101,
        order_index: 1,
        prompt: "2 + 2 = ?",
        image_svg: null,
        options: [
          { key: "A", label: "3" },
          { key: "B", label: "4" },
        ],
        correct_option: "B",
        explanation: "2 ditambah 2 sama dengan 4.",
        steps: ["Jumlahkan 2 dan 2"],
        wrong_notes: ["Kurang 1", ""],
        quick_tip: "Hitung cepat",
      },
    ],
    [{ questionId: 101, selectedOption: "A" }],
  );

  assert.equal(snapshot.length, 1);
  assert.equal(snapshot[0]?.isCorrect, false);
  assert.equal(snapshot[0]?.selectedOption, "A");
  assert.equal(snapshot[0]?.correctOption, "B");
  const resolved = resolveReviewItems(snapshot, []);
  assert.deepEqual(resolved, snapshot);
  assert.deepEqual(resolveReviewItems(null, snapshot), snapshot);
});

test("aggregateProgressFromAttempts mempertahankan bestScore tertinggi dan lastScore terbaru", () => {
  const store = aggregateProgressFromAttempts([
    {
      attempt_id: 20,
      subtest_id: 5,
      subtest_name: "Tes Verbal",
      company_slug: "astra",
      company_name: "Astra Group",
      package_slug: "paket-1",
      package_name: "Paket 1",
      score: 18,
      total_questions: 30,
      finished_at: "2026-11-29T10:00:00.000Z",
    },
    {
      attempt_id: 15,
      subtest_id: 5,
      subtest_name: "Tes Verbal",
      company_slug: "astra",
      company_name: "Astra Group",
      package_slug: "paket-1",
      package_name: "Paket 1",
      score: 26,
      total_questions: 30,
      finished_at: "2026-11-28T10:00:00.000Z",
    },
  ]);

  assert.deepEqual(store.bySubtestId["5"], {
    bestScore: 26,
    lastScore: 18,
    totalQuestions: 30,
    lastAttemptId: 20,
    attemptsCount: 2,
    lastCompletedAt: "2026-11-29T10:00:00.000Z",
  });
  assert.equal(store.recentAttempts.length, 2);
  assert.equal(store.recentAttempts[0]?.attemptId, 20);
});
