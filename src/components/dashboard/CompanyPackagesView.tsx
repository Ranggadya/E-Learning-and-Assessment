"use client";

import Link from "next/link";
import {
  IconArrowRight,
  IconCheckCircle,
  IconChevronRight,
  IconClipboardList,
  IconClock,
  IconLayers,
} from "@/components/ui/Icons";
import { getCompanyMonogram, getPackageKindChips } from "@/lib/assessment/dashboard";
import { useLocalProgress } from "@/lib/client/local-progress";
import type { DashboardCompany } from "@/types/assessment";

interface CompanyPackagesViewProps {
  company: DashboardCompany;
}

export function CompanyPackagesView({ company }: CompanyPackagesViewProps) {
  const progress = useLocalProgress();

  const totalSubtests = company.packages.reduce((acc, pkg) => acc + pkg.subtests.length, 0);
  const completedSubtests = company.packages.reduce(
    (acc, pkg) => acc + pkg.subtests.filter((s) => Boolean(progress.bySubtestId[String(s.id)])).length,
    0,
  );
  const totalQuestions = company.packages.reduce(
    (acc, pkg) =>
      acc + pkg.subtests.reduce((subAcc, s) => subAcc + (s.kind === "QUIZ" ? s.questionCount : 0), 0),
    0,
  );
  const overallPercent = totalSubtests > 0 ? Math.round((completedSubtests / totalSubtests) * 100) : 0;
  // Single Primary Action Rule: sorot hanya satu paket belum tuntas berikutnya sebagai CTA primer.
  const primaryPackageId =
    company.packages.find(
      (pkg) =>
        pkg.subtests.length > 0 &&
        pkg.subtests.some((s) => s.questionCount > 0 && !progress.bySubtestId[String(s.id)]),
    )?.id ??
    company.packages[0]?.id ??
    null;

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-ink-muted">
        <Link href="/" className="transition hover:text-ink">
          Dashboard
        </Link>
        <IconChevronRight className="h-3.5 w-3.5" />
        <span className="font-medium text-ink">{company.name}</span>
      </nav>

      <section className="relative overflow-hidden rounded-3xl border border-line bg-surface p-6 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] sm:p-8 dark:shadow-none">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-brand/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <span
              aria-hidden="true"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-brand to-brand-hover text-lg font-extrabold text-white shadow-md shadow-brand/25"
            >
              {getCompanyMonogram(company.name)}
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">{company.name}</h1>
              {company.description ? (
                <p className="mt-1.5 max-w-[60ch] text-sm text-ink-secondary">{company.description}</p>
              ) : null}
            </div>
          </div>

          <dl className="grid grid-cols-3 gap-3 lg:w-[22rem] lg:shrink-0">
            <div className="rounded-2xl border border-line bg-canvas px-3 py-3">
              <dt className="text-[11px] font-medium text-ink-muted">Paket</dt>
              <dd className="mt-0.5 font-mono text-xl font-bold tabular-nums text-ink">{company.packages.length}</dd>
            </div>
            <div className="rounded-2xl border border-line bg-canvas px-3 py-3">
              <dt className="text-[11px] font-medium text-ink-muted">Soal</dt>
              <dd className="mt-0.5 font-mono text-xl font-bold tabular-nums text-ink">{totalQuestions}</dd>
            </div>
            <div className="rounded-2xl border border-brand/30 bg-brand-soft/50 px-3 py-3">
              <dt className="text-[11px] font-medium text-brand-text">Progres</dt>
              <dd className="mt-0.5 font-mono text-xl font-bold tabular-nums text-brand-text">{overallPercent}%</dd>
            </div>
          </dl>
        </div>

        <div className="relative mt-6">
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="text-ink-muted">Subtes selesai</span>
            <span className="font-mono font-semibold text-ink">
              {completedSubtests}/{totalSubtests}
            </span>
          </div>
          <div
            className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-subtle"
            role="progressbar"
            aria-valuenow={overallPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Progres ${company.name}`}
          >
            <div
              className="h-full rounded-full bg-brand transition-all duration-300"
              style={{ width: `${overallPercent}%` }}
            />
          </div>
        </div>
      </section>

      {company.packages.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-10 text-center">
          <IconLayers className="mx-auto h-8 w-8 text-ink-muted" />
          <p className="mt-2 text-sm text-ink-secondary">Belum ada paket latihan untuk perusahaan ini.</p>
        </div>
      ) : (
        <section aria-labelledby="package-list-heading">
          <h2 id="package-list-heading" className="mb-3 text-sm font-semibold text-ink-secondary">
            Pilih paket latihan
          </h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {company.packages.map((pkg, index) => {
              const subtestCount = pkg.subtests.length;
              const questionCount = pkg.subtests.reduce(
                (acc, s) => acc + (s.kind === "QUIZ" ? s.questionCount : 0),
                0,
              );
              const totalMinutes = Math.max(
                1,
                Math.round(pkg.subtests.reduce((acc, s) => acc + s.durationSeconds, 0) / 60),
              );
              const doneCount = pkg.subtests.filter((s) => Boolean(progress.bySubtestId[String(s.id)])).length;
              const percent = subtestCount > 0 ? Math.round((doneCount / subtestCount) * 100) : 0;
              const isDone = subtestCount > 0 && doneCount === subtestCount;
              const isInProgress = doneCount > 0 && !isDone;
              const isPrimaryPackage = pkg.id === primaryPackageId && !isDone;
              const ctaLabel = isDone ? "Tinjau" : isInProgress ? "Lanjutkan" : "Mulai";
              const kindChips = getPackageKindChips(pkg.subtests);

              return (
                <li key={pkg.id}>
                  <Link
                    href={`/c/${company.slug}/${pkg.slug}`}
                    className={`group flex h-full flex-col rounded-2xl border bg-surface p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_30px_-12px_rgba(15,23,42,0.18)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:hover:shadow-none ${
                      isPrimaryPackage
                        ? "border-brand/50 ring-1 ring-brand/20"
                        : "border-line hover:border-line-strong"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span
                        aria-hidden="true"
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-bold tabular-nums ${
                          isDone
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : isPrimaryPackage
                              ? "bg-brand text-white"
                              : "bg-subtle text-ink-secondary"
                        }`}
                      >
                        {isDone ? <IconCheckCircle className="h-5 w-5" /> : String(index + 1).padStart(2, "0")}
                      </span>
                      {isDone ? (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          Selesai
                        </span>
                      ) : isInProgress ? (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                          Sedang dikerjakan
                        </span>
                      ) : isPrimaryPackage ? (
                        <span className="rounded-full bg-brand-soft px-2.5 py-1 text-[11px] font-semibold text-brand-text">
                          Rekomendasi
                        </span>
                      ) : (
                        <span className="rounded-full bg-subtle px-2.5 py-1 text-[11px] font-medium text-ink-muted">
                          Belum dimulai
                        </span>
                      )}
                    </div>

                    <h3 className="mt-4 text-lg font-bold text-ink transition group-hover:text-brand-text">
                      {pkg.name}
                    </h3>
                    {pkg.description ? (
                      <p className="mt-1 line-clamp-2 text-sm text-ink-secondary">{pkg.description}</p>
                    ) : null}

                    {kindChips.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {kindChips.map((chip) => (
                          <span
                            key={chip}
                            className="rounded-md border border-line bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <IconLayers className="h-3.5 w-3.5" />
                        {subtestCount} subtes
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <IconClipboardList className="h-3.5 w-3.5" />
                        {questionCount} soal
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <IconClock className="h-3.5 w-3.5" />~{totalMinutes} menit
                      </span>
                    </div>

                    <div className="mt-auto pt-5">
                      <div className="flex items-center gap-3">
                        <div
                          className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle"
                          role="progressbar"
                          aria-valuenow={percent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`Progres ${pkg.name}`}
                        >
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${isDone ? "bg-emerald-500" : "bg-brand"}`}
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs font-semibold tabular-nums text-ink">
                          {doneCount}/{subtestCount}
                        </span>
                      </div>
                      <span
                        className={`mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                          isPrimaryPackage
                            ? "bg-brand text-white group-hover:bg-brand-hover"
                            : "border border-line-strong bg-surface text-ink group-hover:bg-subtle"
                        }`}
                      >
                        {ctaLabel}
                        <IconArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
