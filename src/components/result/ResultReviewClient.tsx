"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { QuestionImage } from "@/components/test/QuestionImage";
import {
  IconArrowLeft,
  IconArrowRight,
  IconCheckCircle,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconGrid,
  IconLayers,
  IconMinusCircle,
  IconRotateCcw,
  IconXCircle,
  IconZap,
} from "@/components/ui/Icons";
import { recordLocalAttempt, useLocalProgress } from "@/lib/client/local-progress";
import { formatDateTimeId } from "@/lib/format";
import type { AttemptResult, ReviewItem } from "@/types/assessment";

type ReviewFilter = "all" | "wrong" | "blank" | "correct";
type ReviewViewMode = "single" | "list";

interface PackageSubtestSummary {
  id: number;
  name: string;
}

interface ResultReviewClientProps {
  result: AttemptResult;
  packageSubtests?: PackageSubtestSummary[];
}

const PANEL_CLASS =
  "rounded-2xl border border-line bg-surface shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] dark:shadow-none";

export function ResultReviewClient({
  result,
  packageSubtests = [],
}: ResultReviewClientProps) {
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [viewMode, setViewMode] = useState<ReviewViewMode>("single");
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const progress = useLocalProgress();

  // Simpan hasil ke riwayat lokal browser secara idempoten (berdasarkan attemptId).
  useEffect(() => {
    recordLocalAttempt({
      attemptId: result.attemptId,
      subtestId: result.subtestId,
      subtestName: result.subtestName,
      companySlug: result.companySlug,
      companyName: result.companyName,
      packageSlug: result.packageSlug,
      packageName: result.packageName,
      score: result.score,
      totalQuestions: result.totalQuestions,
      completedAt: result.finishedAt ?? new Date().toISOString(),
    });
  }, [result]);

  // Cari subtes berikutnya dalam paket yang sama: utamakan subtes setelah subtes ini yang belum selesai.
  const nextSubtest = useMemo<PackageSubtestSummary | null>(() => {
    if (packageSubtests.length <= 1) {
      return null;
    }
    const currentIndex = packageSubtests.findIndex((s) => s.id === result.subtestId);
    const afterCurrent =
      currentIndex >= 0 ? packageSubtests.slice(currentIndex + 1) : packageSubtests;

    const unfinishedAfter = afterCurrent.find(
      (s) => s.id !== result.subtestId && !progress.bySubtestId[String(s.id)],
    );
    if (unfinishedAfter) {
      return unfinishedAfter;
    }

    const anyUnfinished = packageSubtests.find(
      (s) => s.id !== result.subtestId && !progress.bySubtestId[String(s.id)],
    );
    if (anyUnfinished) {
      return anyUnfinished;
    }

    return afterCurrent[0] ?? null;
  }, [packageSubtests, progress.bySubtestId, result.subtestId]);

  const finishedAtLabel = useMemo(
    () => (result.finishedAt ? formatDateTimeId(result.finishedAt) : null),
    [result.finishedAt],
  );

  const counts = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let blank = 0;
    for (const item of result.reviewItems) {
      if (item.isCorrect) {
        correct += 1;
      } else if (item.selectedOption === null) {
        blank += 1;
      } else {
        wrong += 1;
      }
    }
    return {
      all: result.reviewItems.length,
      correct,
      wrong,
      blank,
    };
  }, [result.reviewItems]);

  const filteredItems = useMemo(() => {
    return result.reviewItems.filter((item) => {
      if (filter === "correct") {
        return item.isCorrect;
      }
      if (filter === "wrong") {
        return !item.isCorrect && item.selectedOption !== null;
      }
      if (filter === "blank") {
        return item.selectedOption === null;
      }
      return true;
    });
  }, [filter, result.reviewItems]);

  const clampedActiveIndex =
    filteredItems.length > 0 ? Math.min(activeIndex, filteredItems.length - 1) : 0;
  const activeItem = filteredItems[clampedActiveIndex] ?? null;

  // Navigasi keyboard ArrowLeft / ArrowRight saat mode Fokus 1 Soal aktif.
  useEffect(() => {
    if (result.subtestKind !== "QUIZ" || viewMode !== "single" || filteredItems.length <= 1) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setActiveIndex((prev) => Math.max(0, Math.min(prev, filteredItems.length - 1) - 1));
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setActiveIndex((prev) =>
          Math.min(filteredItems.length - 1, Math.min(prev, filteredItems.length - 1) + 1),
        );
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [filteredItems.length, result.subtestKind, viewMode]);

  const accuracy =
    result.totalQuestions > 0 ? Math.round((result.score / result.totalQuestions) * 100) : 0;
  const correctPct =
    result.totalQuestions > 0 ? Math.round((counts.correct / result.totalQuestions) * 100) : 0;
  const wrongPct =
    result.totalQuestions > 0 ? Math.round((counts.wrong / result.totalQuestions) * 100) : 0;
  const blankPct = Math.max(0, 100 - correctPct - wrongPct);

  const performanceBadge =
    accuracy >= 80
      ? {
          label: "Sangat Baik",
          className:
            "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300",
        }
      : accuracy >= 60
        ? {
            label: "Cukup Baik",
            className: "border-brand/30 bg-brand-soft text-brand-text",
          }
        : {
            label: "Perlu Latihan Lagi",
            className:
              "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300",
          };

  function handleSelectFilter(nextFilter: ReviewFilter) {
    setFilter(nextFilter);
    setActiveIndex(0);
  }

  function handleSelectQuestionFromMatrix(item: ReviewItem) {
    const idxInFiltered = filteredItems.findIndex((candidate) => candidate.questionId === item.questionId);
    if (idxInFiltered >= 0) {
      setActiveIndex(idxInFiltered);
      if (viewMode === "list") {
        document
          .getElementById(`review-question-${item.orderIndex}`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }
    // Jika soal yang diklik sedang tersembunyi karena filter aktif, buka filter "all" dan pilih soal tersebut.
    setFilter("all");
    const idxInAll = result.reviewItems.findIndex((candidate) => candidate.questionId === item.questionId);
    setActiveIndex(Math.max(0, idxInAll));
    if (viewMode === "list") {
      window.requestAnimationFrame(() => {
        document
          .getElementById(`review-question-${item.orderIndex}`)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  function renderActionButtons() {
    return (
      <div className="flex flex-wrap items-center gap-2.5">
        <Link
          href={`/c/${result.companySlug}/${result.packageSlug}`}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition hover:bg-subtle"
        >
          <IconArrowLeft className="h-3.5 w-3.5" />
          <span>Daftar Subtes</span>
        </Link>

        <Link
          href={`/test/${result.subtestId}`}
          className={
            nextSubtest
              ? "inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition hover:bg-subtle"
              : "inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-bold text-white transition hover:bg-brand-hover"
          }
        >
          <IconRotateCcw className="h-3.5 w-3.5" />
          <span>Ulangi Subtes</span>
        </Link>

        {nextSubtest ? (
          <Link
            href={`/test/${nextSubtest.id}`}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-bold text-white transition hover:bg-brand-hover"
          >
            <span className="max-w-[220px] truncate">Lanjut: {nextSubtest.name}</span>
            <IconArrowRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        ) : null}
      </div>
    );
  }

  function renderReviewQuestionCard(item: ReviewItem, showSingleStepper: boolean) {
    const isBlank = item.selectedOption === null;

    const statusBadge = item.isCorrect ? (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300">
        <IconCheckCircle className="h-3.5 w-3.5" />
        <span>Jawaban Benar</span>
      </span>
    ) : isBlank ? (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-subtle px-2.5 py-1 text-xs font-semibold text-ink-secondary">
        <IconMinusCircle className="h-3.5 w-3.5" />
        <span>Tidak Dijawab</span>
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800 dark:border-red-800/80 dark:bg-red-950/60 dark:text-red-300">
        <IconXCircle className="h-3.5 w-3.5" />
        <span>Jawaban Salah</span>
      </span>
    );

    return (
      <article
        key={item.questionId}
        id={`review-question-${item.orderIndex}`}
        className={`scroll-mt-20 overflow-hidden ${PANEL_CLASS}`}
      >
        {/* Top Question Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas/70 px-5 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded-lg bg-subtle px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-ink">
              Soal #{item.orderIndex}
            </span>
            {statusBadge}
          </div>

          {showSingleStepper ? (
            <div className="flex items-center gap-1.5">
              <span className="mr-1 font-mono text-xs font-semibold tabular-nums text-ink-muted">
                {clampedActiveIndex + 1} / {filteredItems.length}
              </span>
              <button
                type="button"
                disabled={clampedActiveIndex === 0}
                onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
                aria-label="Soal sebelumnya"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line-strong bg-surface text-ink-secondary transition hover:bg-subtle hover:text-ink disabled:opacity-40"
              >
                <IconChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={clampedActiveIndex >= filteredItems.length - 1}
                onClick={() =>
                  setActiveIndex((prev) => Math.min(filteredItems.length - 1, prev + 1))
                }
                aria-label="Soal berikutnya"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line-strong bg-surface text-ink-secondary transition hover:bg-subtle hover:text-ink disabled:opacity-40"
              >
                <IconChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : null}
        </div>

        {/* Question Body & Options */}
        <div className="p-5 sm:p-6">
          <p className="max-w-[72ch] whitespace-pre-line text-[15px] font-medium leading-relaxed text-ink sm:text-base">
            {item.prompt}
          </p>

          {item.imageSvg !== null ? <QuestionImage svgMarkup={item.imageSvg} /> : null}

          {/* Daftar Lengkap Pilihan Opsi A..E */}
          <ul
            className="mt-5 max-w-[72ch] space-y-2.5"
            aria-label={`Pilihan jawaban soal ${item.orderIndex}`}
          >
            {item.options.map((option, optIdx) => {
              const isCorrectOption = option.key === item.correctOption;
              const isSelectedOption = option.key === item.selectedOption;
              const wrongNote =
                !isCorrectOption && item.wrongNotes?.[optIdx]
                  ? item.wrongNotes[optIdx].trim()
                  : "";

              const rowClass = isCorrectOption
                ? "border-emerald-300 bg-emerald-50/75 dark:border-emerald-800/80 dark:bg-emerald-950/35"
                : isSelectedOption
                  ? "border-red-300 bg-red-50/75 dark:border-red-800/80 dark:bg-red-950/35"
                  : "border-line bg-canvas/55";

              const keyBadgeClass = isCorrectOption
                ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                : isSelectedOption
                  ? "bg-red-600 text-white dark:bg-red-500 dark:text-slate-950"
                  : "border border-line-strong bg-surface text-ink-secondary";

              return (
                <li
                  key={option.key}
                  className={`rounded-xl border px-4 py-3 text-sm transition ${rowClass}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${keyBadgeClass}`}
                      >
                        {option.key}
                      </span>
                      <span
                        className={`leading-relaxed ${
                          isCorrectOption
                            ? "font-semibold text-emerald-950 dark:text-emerald-100"
                            : isSelectedOption
                              ? "font-semibold text-red-950 dark:text-red-100"
                              : "text-ink"
                        }`}
                      >
                        {option.label}
                      </span>
                    </div>

                    {isCorrectOption && isSelectedOption ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200">
                        <IconCheckCircle className="h-3.5 w-3.5" />
                        <span>Jawabanmu · Benar</span>
                      </span>
                    ) : isCorrectOption ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200">
                        <IconCheckCircle className="h-3.5 w-3.5" />
                        <span>Kunci Jawaban</span>
                      </span>
                    ) : isSelectedOption ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800 dark:bg-red-900/70 dark:text-red-200">
                        <IconXCircle className="h-3.5 w-3.5" />
                        <span>Pilihanmu</span>
                      </span>
                    ) : null}
                  </div>

                  {wrongNote ? (
                    <p className="mt-2 border-t border-line/70 pt-2 pl-9 text-xs leading-relaxed text-ink-secondary">
                      <span className="font-semibold text-ink">Mengapa kurang tepat: </span>
                      {wrongNote}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>

          {/* Bagian Pembahasan Terstruktur */}
          {item.explanation || (item.steps && item.steps.length > 0) || item.quickTip ? (
            <div className="mt-6 max-w-[72ch] space-y-4 border-t border-line pt-5">
              {item.explanation ? (
                <div className="rounded-xl bg-canvas p-4">
                  <p className="text-xs font-bold text-ink">Pembahasan Kunci</p>
                  <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
                    {item.explanation}
                  </p>
                </div>
              ) : null}

              {item.steps && item.steps.length > 0 ? (
                <div className="rounded-xl bg-canvas p-4">
                  <p className="text-xs font-bold text-ink">Langkah Pengerjaan</p>
                  <ol className="mt-2.5 space-y-2 text-sm text-ink-secondary">
                    {item.steps.map((step, stepIndex) => (
                      <li key={stepIndex} className="flex items-start gap-2.5">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-brand-soft font-mono text-xs font-bold tabular-nums text-brand-text">
                          {stepIndex + 1}
                        </span>
                        <span className="leading-relaxed">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}

              {item.quickTip ? (
                <div className="flex items-start gap-3 rounded-xl border border-amber-200/80 bg-amber-50/60 px-4 py-3 text-sm text-amber-950 dark:border-amber-800/50 dark:bg-amber-950/35 dark:text-amber-200">
                  <IconZap className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <p className="leading-relaxed">
                    <strong className="font-semibold">Tips cepat:</strong> {item.quickTip}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Footer Navigasi Bawah pada Mode Fokus 1 Soal */}
        {showSingleStepper && filteredItems.length > 1 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas/70 px-5 py-3.5 sm:px-6">
            <button
              type="button"
              disabled={clampedActiveIndex === 0}
              onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition hover:bg-subtle disabled:opacity-40"
            >
              <IconArrowLeft className="h-3.5 w-3.5" />
              <span>Soal Sebelumnya</span>
            </button>

            <span className="hidden text-xs text-ink-muted sm:inline">
              Gunakan tombol panah <kbd className="rounded border border-line-strong bg-surface px-1.5 py-0.5 font-mono text-xs">←</kbd>{" "}
              <kbd className="rounded border border-line-strong bg-surface px-1.5 py-0.5 font-mono text-xs">→</kbd> untuk berpindah soal
            </span>

            <button
              type="button"
              disabled={clampedActiveIndex >= filteredItems.length - 1}
              onClick={() =>
                setActiveIndex((prev) => Math.min(filteredItems.length - 1, prev + 1))
              }
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-bold text-white transition hover:bg-brand-hover disabled:opacity-40"
            >
              <span>Soal Berikutnya</span>
              <IconArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}
      </article>
    );
  }

  // Tampilan Hasil Non-Quiz (PERSONALITY, PAULI, DRAWING)
  if (result.subtestKind !== "QUIZ" && result.result) {
    const nonQuiz = result.result;
    const maxPauliAnswered =
      nonQuiz.kind === "PAULI"
        ? Math.max(1, ...nonQuiz.perColumn.map((c) => c.answered))
        : 1;

    return (
      <div className="space-y-6">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-ink-muted">
          <Link href="/" className="transition hover:text-ink">
            Dashboard
          </Link>
          <IconChevronRight className="h-3.5 w-3.5" />
          <Link href={`/c/${result.companySlug}`} className="transition hover:text-ink">
            {result.companyName}
          </Link>
          <IconChevronRight className="h-3.5 w-3.5" />
          <Link href={`/c/${result.companySlug}/${result.packageSlug}`} className="transition hover:text-ink">
            {result.packageName}
          </Link>
          <IconChevronRight className="h-3.5 w-3.5" />
          <span className="font-medium text-ink">Hasil</span>
        </nav>

        <section className={`overflow-hidden p-5 sm:p-6 ${PANEL_CLASS}`}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-md border border-brand/30 bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-text">
                  Laporan Selesai
                </span>
                {finishedAtLabel ? (
                  <span className="inline-flex items-center gap-1 text-xs text-ink-muted tabular-nums">
                    <IconClock className="h-3.5 w-3.5" />
                    <span>{finishedAtLabel}</span>
                  </span>
                ) : null}
              </div>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-ink">
                {result.subtestName}
              </h1>
              <p className="mt-0.5 text-sm text-ink-secondary">
                {result.companyName} · {result.packageName}
              </p>
            </div>
            {renderActionButtons()}
          </div>
        </section>

        {nonQuiz.kind === "PERSONALITY" ? (
          <section className="space-y-4">
            <p className="text-sm text-ink-secondary">
              Terjawab <strong className="text-ink tabular-nums">{nonQuiz.answered}/{nonQuiz.total}</strong> pernyataan.
              Hasil ini adalah gambaran kecenderungan sikap kerja, bukan nilai benar atau salah.
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              {nonQuiz.traits.map((trait) => (
                <div key={trait.key} className={`p-5 ${PANEL_CLASS}`}>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-bold text-ink">{trait.name}</h2>
                    <span className="shrink-0 rounded-md bg-brand-soft px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-brand-text">
                      {trait.level} ({trait.percent}%)
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">{trait.description}</p>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-subtle">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${trait.percent}%` }} />
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-ink-secondary">{trait.meaning}</p>
                </div>
              ))}
            </div>
          </section>
        ) : nonQuiz.kind === "PAULI" ? (
          <section className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className={`p-4 sm:p-5 ${PANEL_CLASS}`}>
                <span className="text-xs font-medium text-ink-muted">Total Dijawab</span>
                <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-ink">
                  {nonQuiz.totalAnswered}
                </p>
              </div>
              <div className={`p-4 sm:p-5 ${PANEL_CLASS}`}>
                <span className="text-xs font-medium text-ink-muted">Jawaban Benar</span>
                <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {nonQuiz.totalCorrect}
                </p>
              </div>
              <div className={`p-4 sm:p-5 ${PANEL_CLASS}`}>
                <span className="text-xs font-medium text-ink-muted">Tingkat Ketelitian</span>
                <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-brand-text">
                  {nonQuiz.accuracy}%
                </p>
              </div>
            </div>

            <div className={`overflow-x-auto ${PANEL_CLASS}`}>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas text-xs font-semibold text-ink-secondary">
                  <tr>
                    <th className="px-4 py-3">Kolom</th>
                    <th className="px-4 py-3">Dijawab</th>
                    <th className="px-4 py-3">Benar</th>
                    <th className="px-4 py-3">Akurasi</th>
                    <th className="hidden w-56 px-4 py-3 sm:table-cell">Kurva Kecepatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono tabular-nums">
                  {nonQuiz.perColumn.map((col) => {
                    const colAcc = col.answered > 0 ? Math.round((col.correct / col.answered) * 100) : 0;
                    const barPct = Math.round((col.answered / maxPauliAnswered) * 100);
                    return (
                      <tr key={col.column} className="hover:bg-subtle/40">
                        <td className="px-4 py-2.5 font-semibold text-ink">Kolom {col.column}</td>
                        <td className="px-4 py-2.5 text-ink-secondary">{col.answered}</td>
                        <td className="px-4 py-2.5 text-emerald-700 dark:text-emerald-300">{col.correct}</td>
                        <td className="px-4 py-2.5 text-ink-secondary">{colAcc}%</td>
                        <td className="hidden px-4 py-2.5 sm:table-cell">
                          <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
                            <div
                              className="h-full rounded-full bg-brand"
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section className="space-y-6">
            <div className="grid gap-4 md:grid-cols-3">
              {nonQuiz.drawings.map((item) => (
                <div key={item.key} className={`overflow-hidden p-4 ${PANEL_CLASS}`}>
                  <h2 className="text-sm font-bold text-ink">{item.title}</h2>
                  <p className="mt-0.5 text-xs text-ink-muted">{item.instruction}</p>
                  {item.dataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.dataUrl}
                      alt={item.title}
                      className="mt-3 aspect-[4/3] w-full rounded-xl border border-line bg-white object-contain"
                    />
                  ) : (
                    <div className="mt-3 flex aspect-[4/3] items-center justify-center rounded-xl border border-dashed border-line p-6 text-center text-xs text-ink-muted">
                      Tidak ada gambar
                    </div>
                  )}
                </div>
              ))}
            </div>

            {nonQuiz.reflection.length > 0 ? (
              <div className={`p-5 ${PANEL_CLASS}`}>
                <h2 className="text-base font-bold text-ink">Daftar Refleksi Mandiri</h2>
                <ul className="mt-3 max-w-[72ch] space-y-2 text-sm text-ink-secondary">
                  {nonQuiz.reflection.map((item, idx) => (
                    <li key={idx}>
                      <label className="flex cursor-pointer items-start gap-2.5">
                        <input type="checkbox" className="mt-1 h-4 w-4 rounded border-line-strong accent-brand" />
                        <span>{item}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        )}
      </div>
    );
  }

  const filterTabs: { id: ReviewFilter; label: string; count: number }[] = [
    { id: "all", label: "Semua", count: counts.all },
    { id: "wrong", label: "Salah", count: counts.wrong },
    { id: "blank", label: "Kosong", count: counts.blank },
    { id: "correct", label: "Benar", count: counts.correct },
  ];

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-ink-muted">
        <Link href="/" className="transition hover:text-ink">
          Dashboard
        </Link>
        <IconChevronRight className="h-3.5 w-3.5" />
        <Link href={`/c/${result.companySlug}`} className="transition hover:text-ink">
          {result.companyName}
        </Link>
        <IconChevronRight className="h-3.5 w-3.5" />
        <Link href={`/c/${result.companySlug}/${result.packageSlug}`} className="transition hover:text-ink">
          {result.packageName}
        </Link>
        <IconChevronRight className="h-3.5 w-3.5" />
        <span className="font-medium text-ink">Hasil &amp; Pembahasan</span>
      </nav>

      {/* Blok 1: Diagnostic Score Hero Card */}
      <section className={`overflow-hidden ${PANEL_CLASS}`}>
        <div className="grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-center">
          {/* Kiri: Identitas Subtes & Tombol Aksi */}
          <div className="space-y-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${performanceBadge.className}`}
                >
                  {performanceBadge.label}
                </span>
                {finishedAtLabel ? (
                  <span className="inline-flex items-center gap-1 text-xs text-ink-muted tabular-nums">
                    <IconClock className="h-3.5 w-3.5" />
                    <span>{finishedAtLabel}</span>
                  </span>
                ) : null}
              </div>

              <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-[26px]">
                {result.subtestName}
              </h1>
              <p className="mt-1 text-sm text-ink-secondary">
                {result.companyName} · {result.packageName}
              </p>
              <p className="mt-1.5 text-xs text-ink-muted">
                Sistem skor: benar +1, salah atau kosong 0, tanpa pengurangan nilai.
              </p>
            </div>

            {renderActionButtons()}
          </div>

          {/* Kanan: Kartu Metrik Skor & Bar Distribusi 3-Segmen */}
          <div className="rounded-2xl border border-line bg-canvas p-4 sm:p-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <span className="text-xs font-semibold text-ink-muted">Skor Akhir</span>
                <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span className="text-3xl font-extrabold text-ink">{result.score}</span>
                  <span className="text-base font-semibold text-ink-muted">
                    / {result.totalQuestions}
                  </span>
                </div>
              </div>

              <div className="text-right">
                <span className="text-xs font-semibold text-ink-muted">Tingkat Akurasi</span>
                <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-brand-text">
                  {accuracy}%
                </p>
              </div>
            </div>

            {/* 3-Segment Distribution Bar */}
            <div
              className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-subtle"
              role="img"
              aria-label={`Distribusi jawaban: ${counts.correct} benar, ${counts.wrong} salah, ${counts.blank} kosong`}
            >
              {counts.correct > 0 ? (
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${correctPct}%` }}
                />
              ) : null}
              {counts.wrong > 0 ? (
                <div
                  className="h-full bg-red-500 transition-all"
                  style={{ width: `${wrongPct}%` }}
                />
              ) : null}
              {counts.blank > 0 ? (
                <div
                  className="h-full bg-line-strong transition-all"
                  style={{ width: `${blankPct}%` }}
                />
              ) : null}
            </div>

            {/* 3 Clickable Status Metric Tiles */}
            <div className="mt-3.5 grid grid-cols-3 gap-2 text-center">
              <button
                type="button"
                onClick={() => handleSelectFilter(filter === "correct" ? "all" : "correct")}
                aria-pressed={filter === "correct"}
                className={`rounded-xl border px-2.5 py-2 text-left transition ${
                  filter === "correct"
                    ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/60"
                    : "border-line bg-surface hover:bg-subtle/60"
                }`}
              >
                <span className="flex items-center gap-1 text-xs font-medium text-ink-muted">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span>Benar</span>
                </span>
                <span className="mt-0.5 block font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {counts.correct}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectFilter(filter === "wrong" ? "all" : "wrong")}
                aria-pressed={filter === "wrong"}
                className={`rounded-xl border px-2.5 py-2 text-left transition ${
                  filter === "wrong"
                    ? "border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/60"
                    : "border-line bg-surface hover:bg-subtle/60"
                }`}
              >
                <span className="flex items-center gap-1 text-xs font-medium text-ink-muted">
                  <span className="h-2 w-2 rounded-full bg-red-500" />
                  <span>Salah</span>
                </span>
                <span className="mt-0.5 block font-mono text-sm font-bold tabular-nums text-red-700 dark:text-red-300">
                  {counts.wrong}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectFilter(filter === "blank" ? "all" : "blank")}
                aria-pressed={filter === "blank"}
                className={`rounded-xl border px-2.5 py-2 text-left transition ${
                  filter === "blank"
                    ? "border-brand/40 bg-brand-soft"
                    : "border-line bg-surface hover:bg-subtle/60"
                }`}
              >
                <span className="flex items-center gap-1 text-xs font-medium text-ink-muted">
                  <span className="h-2 w-2 rounded-full bg-line-strong" />
                  <span>Kosong</span>
                </span>
                <span className="mt-0.5 block font-mono text-sm font-bold tabular-nums text-ink">
                  {counts.blank}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Blok 2: Workspace Pembahasan 2-Kolom (Navigator Kiri + Inspector Soal Kanan) */}
      {result.reviewItems.length === 0 ? (
        <div className={`p-6 text-sm text-ink-secondary ${PANEL_CLASS}`}>
          Detail jawaban dan pembahasan untuk pengerjaan ini tidak tersedia (kemungkinan soal pada subtes ini telah diperbarui oleh admin), namun skor akhirmu tetap tercatat.
        </div>
      ) : (
        <section
          aria-labelledby="review-workspace-heading"
          className="grid grid-cols-1 gap-6 xl:grid-cols-[280px_minmax(0,1fr)] xl:items-start"
        >
          {/* Sidebar Kiri (Sticky di Desktop): Filter, Peta 5-Kolom, & Mode Tampilan */}
          <aside className={` space-y-5 p-5 xl:sticky xl:top-6 ${PANEL_CLASS}`}>
            <div className="flex items-center justify-between gap-2">
              <h2 id="review-workspace-heading" className="text-sm font-bold text-ink">
                Navigasi Pembahasan
              </h2>
              <span className="font-mono text-xs font-semibold tabular-nums text-ink-muted">
                {filteredItems.length} soal
              </span>
            </div>

            {/* Mode Tampilan: Fokus 1 Soal vs Daftar Semua */}
            <div
              role="group"
              aria-label="Mode tampilan pembahasan"
              className="grid grid-cols-2 gap-1.5 rounded-xl bg-canvas p-1"
            >
              <button
                type="button"
                onClick={() => setViewMode("single")}
                aria-pressed={viewMode === "single"}
                className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  viewMode === "single"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                <IconGrid className="h-3.5 w-3.5" />
                <span>Fokus 1 Soal</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-pressed={viewMode === "list"}
                className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  viewMode === "list"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                <IconLayers className="h-3.5 w-3.5" />
                <span>Daftar Semua</span>
              </button>
            </div>

            {/* Filter Kategori Jawaban */}
            <div>
              <p className="text-xs font-semibold text-ink-muted">Filter Status</p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {filterTabs.map((tab) => {
                  const isActive = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleSelectFilter(tab.id)}
                      aria-pressed={isActive}
                      className={`flex min-h-[36px] items-center justify-between rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? "border-brand/40 bg-brand-soft text-brand-text"
                          : "border-line bg-canvas/70 text-ink-secondary hover:bg-subtle hover:text-ink"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="font-mono tabular-nums opacity-85">{tab.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Peta Nomor Soal 5-Kolom (selaras dengan TestRunner) */}
            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-ink-muted">Peta Nomor Soal</p>
                {filter !== "all" ? (
                  <button
                    type="button"
                    onClick={() => handleSelectFilter("all")}
                    className="text-xs font-semibold text-brand-text hover:underline"
                  >
                    Reset filter
                  </button>
                ) : null}
              </div>

              <div className="mt-2.5 grid grid-cols-6 gap-2 sm:grid-cols-8 xl:grid-cols-5">
                {result.reviewItems.map((item) => {
                  const isBlank = item.selectedOption === null;
                  const isCurrentSelected =
                    viewMode === "single" && activeItem?.questionId === item.questionId;
                  const isDimmedByFilter =
                    filter !== "all" &&
                    !filteredItems.some((candidate) => candidate.questionId === item.questionId);

                  const toneClass = item.isCorrect
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : isBlank
                      ? "border-line bg-canvas text-ink-secondary hover:bg-subtle"
                      : "border-red-300 bg-red-50 text-red-800 hover:bg-red-100 dark:border-red-800/80 dark:bg-red-950/60 dark:text-red-300";

                  return (
                    <button
                      key={item.questionId}
                      type="button"
                      onClick={() => handleSelectQuestionFromMatrix(item)}
                      aria-current={isCurrentSelected ? "step" : undefined}
                      aria-label={`Soal ${item.orderIndex} (${
                        item.isCorrect ? "Benar" : isBlank ? "Tidak dijawab" : "Salah"
                      })`}
                      className={`flex h-9 items-center justify-center rounded-lg border font-mono text-xs font-bold tabular-nums transition ${toneClass} ${
                        isCurrentSelected
                          ? "ring-2 ring-brand ring-offset-2 ring-offset-surface"
                          : ""
                      } ${isDimmedByFilter ? "opacity-35" : ""}`}
                    >
                      {item.orderIndex}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="mt-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                  <span>Benar</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-red-500" />
                  <span>Salah</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-line-strong" />
                  <span>Kosong</span>
                </span>
              </div>
            </div>
          </aside>

          {/* Area Kanan: Inspector Soal Tunggal atau Daftar Semua Soal */}
          <div className="min-w-0">
            {filteredItems.length === 0 ? (
              <div className={`p-8 text-center ${PANEL_CLASS}`}>
                <p className="text-sm font-medium text-ink-secondary">
                  Tidak ada soal pada kategori filter ini.
                </p>
                <button
                  type="button"
                  onClick={() => handleSelectFilter("all")}
                  className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-xl border border-line-strong bg-surface px-4 py-2 text-xs font-bold text-ink transition hover:bg-subtle"
                >
                  Tampilkan Semua Soal ({counts.all})
                </button>
              </div>
            ) : viewMode === "single" && activeItem ? (
              renderReviewQuestionCard(activeItem, true)
            ) : (
              <div className="space-y-4">
                {filteredItems.map((item) => renderReviewQuestionCard(item, false))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
