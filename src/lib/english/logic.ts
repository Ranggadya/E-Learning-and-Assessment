import { parsePgInt4Id } from "@/lib/format";
import type {
  CefrLevel,
  EnglishQuizQuestion,
  EnglishWord,
  EnglishWordInput,
} from "@/types/english";
import { CEFR_LEVELS, LEITNER_BOX_DAYS } from "./constants";

export function isCefrLevel(value: unknown): value is CefrLevel {
  return typeof value === "string" && (CEFR_LEVELS as readonly string[]).includes(value);
}

export function isValidAnonUserId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(value);
}

export function isUndefinedTableError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "42P01"
  );
}

export function normalizeKamusParams(raw: {
  cefr?: string;
  pos?: string;
  q?: string;
  page?: string | number;
  pageSize?: number;
}): {
  cefr: CefrLevel | "";
  pos: string;
  q: string;
  page: number;
  pageSize: number;
} {
  const cefr = raw.cefr && isCefrLevel(raw.cefr) ? raw.cefr : "";
  const pos = raw.pos?.trim() ?? "";
  const q = raw.q?.trim() ?? "";
  const parsedPage = Number(raw.page ?? 1);
  const page = Number.isFinite(parsedPage) ? Math.max(1, Math.trunc(parsedPage)) : 1;
  const parsedSize = Number(raw.pageSize ?? 50);
  const pageSize = Number.isFinite(parsedSize)
    ? Math.min(100, Math.max(1, Math.trunc(parsedSize)))
    : 50;
  return { cefr, pos, q, page, pageSize };
}

export function buildKamusUrl(params: {
  cefr?: string;
  pos?: string;
  q?: string;
  page?: number;
}): string {
  const sp = new URLSearchParams();
  if (params.cefr) sp.set("cefr", params.cefr);
  if (params.pos) sp.set("pos", params.pos);
  if (params.q) sp.set("q", params.q);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  const qs = sp.toString();
  return `/materi/kamus${qs ? `?${qs}` : ""}`;
}

export interface IndexedEnglishWord {
  item: EnglishWord;
  wordLower: string;
  posLower: string;
  posTokens: readonly string[];
  meaningLower: string;
  meaningWordTokens: readonly string[];
  exampleLower: string;
}

function splitPosTokens(rawPos: string): string[] {
  return rawPos
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
}

export function extractAtomicPosList(words: readonly { pos: string }[]): string[] {
  const set = new Set<string>();
  for (const w of words) {
    for (const token of splitPosTokens(w.pos)) {
      set.add(token);
    }
  }
  return Array.from(set).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function buildEnglishSearchIndex(words: readonly EnglishWord[]): IndexedEnglishWord[] {
  let alreadySorted = true;
  const indexed: IndexedEnglishWord[] = words.map((item, idx) => {
    const wordLower = item.word.toLowerCase();
    const posLower = item.pos.trim().toLowerCase();
    const meaningLower = item.meaning_id.toLowerCase();
    const exampleLower = `${item.example_en} ${item.example_id}`.toLowerCase();
    if (alreadySorted && idx > 0) {
      const prev = words[idx - 1];
      const prevLower = prev.word.toLowerCase();
      if (prevLower > wordLower || (prevLower === wordLower && prev.no > item.no)) {
        alreadySorted = false;
      }
    }
    return {
      item,
      wordLower,
      posLower,
      posTokens: splitPosTokens(item.pos),
      meaningLower,
      meaningWordTokens: meaningLower
        .split(/[^a-z0-9-]+/)
        .map((t) => t.replace(/^-+|-+$/g, ""))
        .filter(Boolean),
      exampleLower,
    };
  });

  if (!alreadySorted) {
    indexed.sort((a, b) => {
      if (a.wordLower !== b.wordLower) {
        return a.wordLower < b.wordLower ? -1 : 1;
      }
      return a.item.no - b.item.no;
    });
  }

  return indexed;
}

export function splitHighlightSegments(
  text: string,
  rawQuery: string,
): Array<{ text: string; matched: boolean }> {
  const q = rawQuery.trim();
  if (!q || !text) {
    return [{ text, matched: false }];
  }
  const uniqueTokens = Array.from(
    new Set(
      q
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    ),
  ).sort((a, b) => b.length - a.length);

  if (uniqueTokens.length === 0) {
    return [{ text, matched: false }];
  }

  const escaped = uniqueTokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const lowerSet = new Set(uniqueTokens);
  const parts = text.split(regex);
  if (parts.length <= 1) {
    return [{ text, matched: false }];
  }

  const segments: Array<{ text: string; matched: boolean }> = [];
  for (const part of parts) {
    if (!part) continue;
    segments.push({ text: part, matched: lowerSet.has(part.toLowerCase()) });
  }
  return segments;
}

function computeRelevanceTier(
  entry: IndexedEnglishWord,
  qLower: string,
  tokens: readonly string[],
): number | null {
  for (const token of tokens) {
    if (
      !entry.wordLower.includes(token) &&
      !entry.meaningLower.includes(token) &&
      !entry.exampleLower.includes(token)
    ) {
      return null;
    }
  }

  if (entry.wordLower === qLower) return 0;
  if (entry.wordLower.startsWith(qLower)) return 1;
  if (tokens.every((t) => entry.meaningWordTokens.includes(t))) return 2;
  if (entry.wordLower.includes(qLower) || tokens.every((t) => entry.wordLower.includes(t))) {
    return 3;
  }
  if (entry.meaningLower.includes(qLower) || tokens.every((t) => entry.meaningLower.includes(t))) {
    return 4;
  }
  return 5;
}

export function searchEnglishWords(
  index: readonly IndexedEnglishWord[],
  rawParams: {
    cefr?: string;
    pos?: string;
    q?: string;
    page?: string | number;
    pageSize?: number;
  },
): {
  items: EnglishWord[];
  total: number;
  page: number;
  pageSize: number;
} {
  const { cefr, pos, q, page: requestedPage, pageSize } = normalizeKamusParams(rawParams);
  const posLower = pos.toLowerCase();
  const qLower = q.toLowerCase();
  const qTokens = qLower ? qLower.split(/\s+/).filter(Boolean) : [];

  let matchedItems: EnglishWord[];

  if (qTokens.length === 0) {
    matchedItems = [];
    for (const entry of index) {
      if (cefr && entry.item.cefr !== cefr) continue;
      if (posLower && entry.posLower !== posLower && !entry.posTokens.includes(posLower)) {
        continue;
      }
      matchedItems.push(entry.item);
    }
  } else {
    const scored: Array<{ entry: IndexedEnglishWord; tier: number }> = [];
    for (const entry of index) {
      if (cefr && entry.item.cefr !== cefr) continue;
      if (posLower && entry.posLower !== posLower && !entry.posTokens.includes(posLower)) {
        continue;
      }
      const tier = computeRelevanceTier(entry, qLower, qTokens);
      if (tier !== null) {
        scored.push({ entry, tier });
      }
    }
    scored.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      if (a.entry.wordLower !== b.entry.wordLower) {
        return a.entry.wordLower < b.entry.wordLower ? -1 : 1;
      }
      return a.entry.item.no - b.entry.item.no;
    });
    matchedItems = scored.map((s) => s.entry.item);
  }

  const total = matchedItems.length;
  if (total === 0) {
    return { items: [], total: 0, page: 1, pageSize };
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * pageSize;

  return {
    items: matchedItems.slice(offset, offset + pageSize),
    total,
    page,
    pageSize,
  };
}

export function computeNextLeitnerState(
  currentBox: number | null | undefined,
  known: boolean,
  now: Date = new Date(),
): { nextBox: number; intervalDays: number; nextReviewAt: Date } {
  const baseBox =
    typeof currentBox === "number" && currentBox >= 1 && currentBox <= 5 ? currentBox : 0;
  const nextBox = known ? Math.min(5, baseBox === 0 ? 2 : baseBox + 1) : 1;
  const intervalDays = LEITNER_BOX_DAYS[nextBox] ?? 1;
  const nextReviewAt = new Date(now.getTime() + intervalDays * 86_400_000);
  return { nextBox, intervalDays, nextReviewAt };
}

export function validateEnglishWordsJson(
  raw: unknown,
): { ok: true; words: EnglishWordInput[] } | { ok: false; errors: string[] } {
  if (!Array.isArray(raw)) {
    return { ok: false, errors: ["Format JSON harus berupa array daftar kata."] };
  }
  if (raw.length === 0) {
    return { ok: false, errors: ["Array kata tidak boleh kosong."] };
  }
  if (raw.length > 10_000) {
    return { ok: false, errors: ["Maksimal 10.000 kata dalam satu file."] };
  }

  const errors: string[] = [];
  const seenNo = new Set<number>();
  const words: EnglishWordInput[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    const label = `Baris #${i + 1}`;
    if (!item || typeof item !== "object") {
      errors.push(`${label}: harus berupa objek.`);
      if (errors.length >= 30) break;
      continue;
    }
    const rec = item as Record<string, unknown>;
    const no = rec.no;
    const word = typeof rec.word === "string" ? rec.word.trim() : "";
    const pos = typeof rec.pos === "string" ? rec.pos.trim() : "";
    const meaning_id = typeof rec.meaning_id === "string" ? rec.meaning_id.trim() : "";
    const example_en = typeof rec.example_en === "string" ? rec.example_en.trim() : "";
    const example_id = typeof rec.example_id === "string" ? rec.example_id.trim() : "";
    const cefr = rec.cefr;

    if (typeof no !== "number" || !Number.isInteger(no) || no < 1) {
      errors.push(`${label}: 'no' harus bilangan bulat positif.`);
    } else if (seenNo.has(no)) {
      errors.push(`${label}: nomor urut 'no' (${no}) duplikat dalam file.`);
    } else {
      seenNo.add(no);
    }

    if (!word) errors.push(`${label}: 'word' wajib diisi.`);
    if (!pos) errors.push(`${label}: 'pos' wajib diisi.`);
    if (!meaning_id) errors.push(`${label}: 'meaning_id' wajib diisi.`);
    if (!example_en) errors.push(`${label}: 'example_en' wajib diisi.`);
    if (!example_id) errors.push(`${label}: 'example_id' wajib diisi.`);
    if (!isCefrLevel(cefr)) {
      errors.push(`${label}: 'cefr' harus salah satu dari A1, A2, B1, B2, C1.`);
    }

    if (errors.length >= 30) break;

    if (
      typeof no === "number" &&
      Number.isInteger(no) &&
      no >= 1 &&
      word &&
      pos &&
      meaning_id &&
      example_en &&
      example_id &&
      isCefrLevel(cefr)
    ) {
      words.push({ no, word, pos, meaning_id, example_en, example_id, cefr });
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, words };
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function parseEnglishQuizProgressPayload(
  raw: unknown,
): Array<{ wordId: number; known: boolean }> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const body = raw as { results?: unknown };
  if (!Array.isArray(body.results) || body.results.length === 0 || body.results.length > 50) {
    return null;
  }

  const byWordId = new Map<number, boolean>();
  for (const entry of body.results) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return null;
    }
    const rec = entry as { wordId?: unknown; known?: unknown };
    const wordId = parsePgInt4Id(rec.wordId);
    if (wordId === null || typeof rec.known !== "boolean") {
      return null;
    }
    byWordId.set(wordId, rec.known);
  }

  return Array.from(byWordId, ([wordId, known]) => ({ wordId, known }));
}

export function buildQuizQuestionsFromPool(
  pool: EnglishWord[],
  count = 10,
): EnglishQuizQuestion[] {
  if (pool.length < 4) {
    return [];
  }

  const safeCount = Number.isFinite(count) ? Math.min(50, Math.max(1, Math.trunc(count))) : 10;
  const targets = shuffleArray(pool).slice(0, Math.min(safeCount, pool.length));

  return targets.map((target, index) => {
    const direction: "en_to_id" | "id_to_en" = index % 2 === 0 ? "en_to_id" : "id_to_en";
    const valueOf = (w: EnglishWord) => (direction === "en_to_id" ? w.meaning_id : w.word);
    const correctAnswer = valueOf(target);

    // Prioritas pengecoh dievaluasi malas (lazy) agar tidak memfilter 1.000 kata 4x bila grup pertama sudah cukup.
    const candidatePredicates: Array<(w: EnglishWord) => boolean> = [
      (w) => w.id !== target.id && w.pos === target.pos && w.cefr === target.cefr,
      (w) => w.id !== target.id && w.pos === target.pos && w.cefr !== target.cefr,
      (w) => w.id !== target.id && w.pos !== target.pos && w.cefr === target.cefr,
      (w) => w.id !== target.id && w.pos !== target.pos && w.cefr !== target.cefr,
    ];

    const distractorSet = new Set<string>();
    for (const match of candidatePredicates) {
      for (const candidate of shuffleArray(pool.filter(match))) {
        const val = valueOf(candidate);
        if (val !== correctAnswer) {
          distractorSet.add(val);
        }
        if (distractorSet.size >= 3) break;
      }
      if (distractorSet.size >= 3) break;
    }

    const options = shuffleArray([correctAnswer, ...Array.from(distractorSet).slice(0, 3)]);

    return {
      wordId: target.id,
      no: target.no,
      direction,
      prompt: direction === "en_to_id" ? target.word : target.meaning_id,
      pos: target.pos,
      cefr: target.cefr,
      exampleEn: target.example_en,
      exampleId: target.example_id,
      options,
      correctAnswer,
    };
  });
}
