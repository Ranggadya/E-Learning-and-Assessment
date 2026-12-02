import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KamusExplorerClient } from "@/components/materi/KamusExplorerClient";
import { getCurrentLearner } from "@/lib/auth/learner-auth";
import { normalizeKamusParams } from "@/lib/english/logic";
import { queryEnglishDictionary } from "@/lib/english/queries";

export const metadata: Metadata = {
  title: "Kamus Oxford 3000 · Materi Bahasa Inggris",
};

interface KamusPageProps {
  searchParams: Promise<{
    cefr?: string;
    pos?: string;
    q?: string;
    page?: string;
  }>;
}

export default async function KamusPage({ searchParams }: KamusPageProps) {
  const [learner, sp] = await Promise.all([getCurrentLearner(), searchParams]);
  if (!learner) {
    redirect("/login?expired=1");
  }

  const {
    cefr: activeCefr,
    pos: activePos,
    q: activeQ,
    page: requestedPage,
  } = normalizeKamusParams(sp);

  const dict = await queryEnglishDictionary({
    cefr: activeCefr || undefined,
    pos: activePos || undefined,
    q: activeQ || undefined,
    page: requestedPage,
    pageSize: 50,
  });

  return (
    <KamusExplorerClient
      initialCefr={activeCefr}
      initialPos={activePos}
      initialQ={activeQ}
      initialPage={dict.page}
      pageSize={dict.pageSize}
      initialItems={dict.items}
      initialTotal={dict.total}
      posList={dict.posList}
    />
  );
}
