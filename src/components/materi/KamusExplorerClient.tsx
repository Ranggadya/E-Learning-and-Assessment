"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LevelBadge } from "@/components/ui/QuestionTypeBadge";
import {
  IconArrowLeft,
  IconArrowRight,
  IconClose,
  IconSearch,
} from "@/components/ui/Icons";
import { CEFR_LEVELS } from "@/lib/english/constants";
import {
  buildEnglishSearchIndex,
  buildKamusUrl,
  extractAtomicPosList,
  searchEnglishWords,
  splitHighlightSegments,
  type IndexedEnglishWord,
} from "@/lib/english/logic";
import type { CefrLevel, EnglishWord } from "@/types/english";

interface KamusExplorerClientProps {
  initialCefr: CefrLevel | "";
  initialPos: string;
  initialQ: string;
  initialPage: number;
  pageSize: number;
  initialItems: EnglishWord[];
  initialTotal: number;
  posList: string[];
}

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-text";
const PANEL_SHADOW =
  "shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] dark:shadow-none";
const CELL_BASE = "block md:table-cell md:px-5 md:py-3.5 md:align-top";

// Cache modul di memori browser agar berpindah halaman kembali ke /materi/kamus instan 0ms tanpa fetch ulang.
let cachedIndexMemory: {
  index: IndexedEnglishWord[];
  posList: string[];
} | null = null;
let inflightIndexPromise: Promise<{
  index: IndexedEnglishWord[];
  posList: string[];
} | null> | null = null;

function loadClientDictionaryIndex(): Promise<{
  index: IndexedEnglishWord[];
  posList: string[];
} | null> {
  if (cachedIndexMemory) {
    return Promise.resolve(cachedIndexMemory);
  }
  if (!inflightIndexPromise) {
    inflightIndexPromise = fetch("/api/materi/kamus-index")
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as { words?: EnglishWord[] };
        if (!Array.isArray(data.words) || data.words.length === 0) return null;
        const built = {
          index: buildEnglishSearchIndex(data.words),
          posList: extractAtomicPosList(data.words),
        };
        cachedIndexMemory = built;
        return built;
      })
      .catch(() => null)
      .finally(() => {
        inflightIndexPromise = null;
      });
  }
  return inflightIndexPromise;
}

function highlightMatch(text: string, rawQuery: string): React.ReactNode {
  const segments = splitHighlightSegments(text, rawQuery);
  if (segments.length <= 1 && !segments[0]?.matched) {
    return text;
  }
  return segments.map((seg, idx) =>
    seg.matched ? (
      <mark
        key={idx}
        className="rounded bg-brand-soft px-0.5 font-bold text-brand-text"
      >
        {seg.text}
      </mark>
    ) : (
      seg.text
    ),
  );
}

export function KamusExplorerClient({
  initialCefr,
  initialPos,
  initialQ,
  initialPage,
  pageSize,
  initialItems,
  initialTotal,
  posList: initialPosList,
}: KamusExplorerClientProps) {
  const router = useRouter();
  const [cefr, setCefr] = useState<CefrLevel | "">(initialCefr);
  const [pos, setPos] = useState<string>(initialPos);
  const [query, setQuery] = useState<string>(initialQ);
  const [page, setPage] = useState<number>(initialPage);
  const [loadedIndex, setLoadedIndex] = useState<{
    index: IndexedEnglishWord[];
    posList: string[];
  } | null>(() => cachedIndexMemory);

  const deferredQuery = useDeferredValue(query);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Prefetch indeks 3.000+ kata di latar belakang saat halaman dibuka.
  useEffect(() => {
    if (cachedIndexMemory) {
      return;
    }
    let cancelled = false;
    loadClientDictionaryIndex().then((built) => {
      if (!cancelled && built) {
        setLoadedIndex(built);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Pintasan keyboard '/' untuk langsung fokus ke kotak pencarian.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      event.preventDefault();
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const activeResult = useMemo(() => {
    if (!loadedIndex) {
      return {
        items: initialItems,
        total: initialTotal,
        page: initialPage,
        pageSize,
        posList: initialPosList,
      };
    }
    const searched = searchEnglishWords(loadedIndex.index, {
      cefr,
      pos,
      q: deferredQuery,
      page,
      pageSize,
    });
    return {
      ...searched,
      posList: loadedIndex.posList.length > 0 ? loadedIndex.posList : initialPosList,
    };
  }, [
    cefr,
    deferredQuery,
    initialItems,
    initialPage,
    initialPosList,
    initialTotal,
    loadedIndex,
    page,
    pageSize,
    pos,
  ]);

  // Sinkronkan URL di address bar: pasif (replaceState) bila indeks sudah ada, atau fallback ke server bila unduhan indeks gagal.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const targetPage = loadedIndex ? activeResult.page : page;
      const nextUrl = buildKamusUrl({
        cefr,
        pos,
        q: deferredQuery.trim(),
        page: targetPage,
      });
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl === currentUrl) {
        return;
      }
      if (loadedIndex) {
        window.history.replaceState(null, "", nextUrl);
        return;
      }
      loadClientDictionaryIndex().then((built) => {
        if (built) {
          setLoadedIndex(built);
          window.history.replaceState(null, "", nextUrl);
        } else {
          router.replace(nextUrl);
        }
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [activeResult.page, cefr, deferredQuery, loadedIndex, page, pos, router]);

  const totalPages = Math.max(1, Math.ceil(activeResult.total / activeResult.pageSize));
  const hasActiveFilters = Boolean(cefr || pos || query.trim());

  const chipClass = (selected: boolean) =>
    `inline-flex min-h-[40px] items-center rounded-xl border px-3 py-2 text-xs font-bold transition ${FOCUS_RING} ${
      selected
        ? "border-brand/40 bg-brand-soft text-brand-text"
        : "border-line-strong bg-canvas text-ink-secondary hover:bg-subtle hover:text-ink"
    }`;

  function handleSelectCefr(nextCefr: CefrLevel | "") {
    setCefr(nextCefr);
    setPage(1);
  }

  function handleSelectPos(nextPos: string) {
    setPos(nextPos);
    setPage(1);
  }

  function handleChangeQuery(nextQ: string) {
    setQuery(nextQ);
    setPage(1);
  }

  function handleResetAll() {
    setCefr("");
    setPos("");
    setQuery("");
    setPage(1);
    searchInputRef.current?.focus();
  }

  function handleGoToPage(nextPage: number) {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="space-y-5">
      {/* Header & Tombol Aksi */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            href="/materi"
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg text-xs font-semibold text-ink-secondary transition hover:text-ink ${FOCUS_RING}`}
          >
            <IconArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Daftar Materi</span>
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
            Kamus Oxford 3000 Bahasa Inggris
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {deferredQuery.trim()
              ? "Diurutkan otomatis berdasarkan kemiripan kata & arti · 50 kata per halaman."
              : "Terurut berdasarkan abjad (A–Z) · Tekan / untuk langsung mencari kata."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={cefr ? `/materi/kamus/kuis?cefr=${cefr}` : "/materi/kamus/kuis"}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-hover ${FOCUS_RING}`}
          >
            <span>Kuis Pilihan Ganda{cefr ? ` (${cefr})` : ""}</span>
          </Link>
        </div>
      </div>

      {/* Panel Filter Instan: Chip CEFR, Kotak Cari Live, dan Jenis Kata */}
      <section
        aria-labelledby="kamus-filter-heading"
        className={`space-y-4 rounded-2xl border border-line bg-surface p-4 ${PANEL_SHADOW}`}
      >
        <h2 id="kamus-filter-heading" className="sr-only">
          Filter Kosakata
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-bold text-ink-muted">Level CEFR:</span>
          <button
            type="button"
            onClick={() => handleSelectCefr("")}
            aria-pressed={cefr === ""}
            className={chipClass(cefr === "")}
          >
            Semua
          </button>
          {CEFR_LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => handleSelectCefr(lvl)}
              aria-pressed={cefr === lvl}
              className={chipClass(cefr === lvl)}
            >
              {lvl}
            </button>
          ))}
        </div>

        <div
          role="search"
          className="grid grid-cols-1 gap-2.5 md:grid-cols-[1fr_220px_auto]"
        >
          <div className="relative">
            <label htmlFor="kamus-search" className="sr-only">
              Cari kata bahasa Inggris, arti Indonesia, atau contoh kalimat
            </label>
            <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              ref={searchInputRef}
              id="kamus-search"
              type="search"
              name="q"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => handleChangeQuery(e.target.value)}
              placeholder="Ketik kata Inggris atau arti Indonesia (instan)..."
              className={`min-h-[42px] w-full rounded-full border border-line-strong bg-canvas py-2 pl-9 pr-10 text-sm text-ink placeholder:text-ink-muted focus:border-brand [&::-webkit-search-cancel-button]:hidden ${FOCUS_RING}`}
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  handleChangeQuery("");
                  searchInputRef.current?.focus();
                }}
                aria-label="Bersihkan kata kunci pencarian"
                className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted transition hover:bg-subtle hover:text-ink"
              >
                <IconClose className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute right-3.5 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink-muted sm:inline-block"
              >
                /
              </kbd>
            )}
          </div>

          <div>
            <label htmlFor="kamus-pos" className="sr-only">
              Filter jenis kata
            </label>
            <select
              id="kamus-pos"
              name="pos"
              value={pos}
              onChange={(e) => handleSelectPos(e.target.value)}
              className={`min-h-[42px] w-full rounded-xl border border-line-strong bg-canvas px-3 py-2 text-sm text-ink focus:border-brand ${FOCUS_RING}`}
            >
              <option value="">Semua jenis kata</option>
              {activeResult.posList.map((posItem) => (
                <option key={posItem} value={posItem}>
                  {posItem}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters ? (
            <div className="flex items-center">
              <button
                type="button"
                onClick={handleResetAll}
                className={`inline-flex min-h-[42px] w-full items-center justify-center rounded-xl border border-line-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink-secondary transition hover:bg-subtle hover:text-ink md:w-auto ${FOCUS_RING}`}
              >
                Reset Filter
              </button>
            </div>
          ) : null}
        </div>
      </section>

      {/* Info Jumlah & Daftar Kata */}
      <section aria-labelledby="kamus-list-heading" className="space-y-3">
        <h2 id="kamus-list-heading" className="sr-only">
          Daftar Kosakata
        </h2>

        <div
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary tabular-nums"
        >
          <span>
            Menampilkan <strong className="text-ink">{activeResult.items.length}</strong> dari{" "}
            <strong className="text-ink">{activeResult.total.toLocaleString("id-ID")}</strong> kata
            (Halaman {activeResult.page} dari {totalPages})
          </span>
        </div>

        {activeResult.items.length === 0 ? (
          <div className={`rounded-2xl border border-line bg-surface p-8 text-center ${PANEL_SHADOW}`}>
            <p className="text-sm font-semibold text-ink">
              {activeResult.posList.length === 0
                ? "Database kamus masih kosong."
                : "Tidak ada kata yang cocok dengan pencarian ini."}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetAll}
                className={`mt-3 inline-flex min-h-[38px] items-center rounded-xl border border-line-strong bg-canvas px-3.5 py-1.5 text-xs font-bold text-ink transition hover:bg-subtle ${FOCUS_RING}`}
              >
                Tampilkan Semua Kata
              </button>
            ) : null}
          </div>
        ) : (
          <div className={`overflow-hidden rounded-2xl border border-line bg-surface ${PANEL_SHADOW}`}>
            <table role="table" className="block w-full table-fixed border-collapse text-left md:table">
              <caption className="sr-only">Daftar kosakata kamus bahasa Inggris</caption>
              <thead role="rowgroup" className="sr-only md:not-sr-only md:table-header-group">
                <tr role="row" className="border-b border-line bg-canvas text-xs font-semibold text-ink-secondary">
                  <th role="columnheader" scope="col" className="w-[28%] px-5 py-3.5">
                    Kata
                  </th>
                  <th role="columnheader" scope="col" className="w-[27%] px-5 py-3.5">
                    Arti Indonesia
                  </th>
                  <th role="columnheader" scope="col" className="w-[45%] px-5 py-3.5">
                    Contoh Kalimat
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup" className="block divide-y divide-line md:table-row-group">
                {activeResult.items.map((item) => (
                  <tr
                    key={item.id}
                    role="row"
                    className="block space-y-1 px-4 py-3.5 transition hover:bg-canvas/70 md:table-row md:space-y-0 md:p-0"
                  >
                    <td role="cell" className={`min-w-0 ${CELL_BASE}`}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="break-words text-sm font-bold tracking-tight text-ink">
                          {highlightMatch(item.word, deferredQuery)}
                        </span>
                        <span className="rounded bg-subtle px-1.5 py-0.5 text-xs font-medium text-ink-secondary">
                          {item.pos}
                        </span>
                        <LevelBadge level={item.cefr} />
                      </div>
                    </td>
                    <td role="cell" className={`text-sm font-semibold text-brand-text ${CELL_BASE}`}>
                      {highlightMatch(item.meaning_id, deferredQuery)}
                    </td>
                    <td role="cell" className={`text-xs leading-relaxed ${CELL_BASE}`}>
                      <p className="font-medium text-ink">
                        &ldquo;{highlightMatch(item.example_en, deferredQuery)}&rdquo;
                      </p>
                      <p className="mt-0.5 text-ink-secondary">
                        {highlightMatch(item.example_id, deferredQuery)}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Navigasi Paginasi Instan (50 per halaman) */}
      {totalPages > 1 ? (
        <nav
          aria-label="Paginasi kamus"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 ${PANEL_SHADOW}`}
        >
          <div>
            <button
              type="button"
              disabled={activeResult.page <= 1}
              onClick={() => handleGoToPage(activeResult.page - 1)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line-strong bg-canvas px-3 py-2 text-xs font-bold text-ink transition hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
            >
              <IconArrowLeft className="h-3.5 w-3.5" />
              <span>Sebelumnya</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => p === 1 || p === totalPages || Math.abs(p - activeResult.page) <= 2)
              .map((p, idx, arr) => {
                const prev = arr[idx - 1];
                const showEllipsis = prev !== undefined && p - prev > 1;
                return (
                  <span key={p} className="inline-flex items-center gap-1.5">
                    {showEllipsis ? (
                      <span aria-hidden="true" className="px-1 text-xs text-ink-muted">
                        …
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => handleGoToPage(p)}
                      aria-label={`Halaman ${p}`}
                      aria-current={p === activeResult.page ? "page" : undefined}
                      className={`inline-flex h-10 min-w-10 items-center justify-center rounded-xl px-2 text-xs font-bold tabular-nums transition ${FOCUS_RING} ${
                        p === activeResult.page
                          ? "bg-brand text-white"
                          : "border border-line-strong bg-canvas text-ink-secondary hover:bg-subtle hover:text-ink"
                      }`}
                    >
                      {p}
                    </button>
                  </span>
                );
              })}
          </div>

          <div>
            <button
              type="button"
              disabled={activeResult.page >= totalPages}
              onClick={() => handleGoToPage(activeResult.page + 1)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line-strong bg-canvas px-3 py-2 text-xs font-bold text-ink transition hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
            >
              <span>Berikutnya</span>
              <IconArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}
