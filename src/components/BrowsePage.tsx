import { Suspense } from "react";
import { buildIndex } from "@/lib/questionIndexServer";
import { loadQuestions } from "@/lib/questions";
import type { Question } from "@/types/question";
import { rowInPool, type QuestionPool } from "@/lib/questionIndex";
import BrowseClient from "@/components/BrowseClient";
import { isFreeCategory } from "@/lib/access";

// Shared server view for /browse (answered) and /browse/unanswered.
export default function BrowsePage({ pool }: { pool: QuestionPool }) {
  const index = buildIndex();
  if (index.total === 0) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-10">
        <p className="rounded-xl border border-zinc-200 bg-white p-4 text-sm dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300">Сорилго алга. data/ хавтсыг шалгана уу.</p>
      </div>
    );
  }
  // first page of this pool is rendered server-side: no skeleton flash, no first fetch
  const { questions } = loadQuestions();
  const byId = new Map(questions.map((q) => [q.id, q]));
  const firstPage = index.rows
    .filter((r) => rowInPool(r, pool))
    .slice(0, 20)
    .map((r) => byId.get(r[0]))
    // This page is cached and served to everyone, so it may only carry free-category content.
    // Paid questions are fetched per user from /api/questions, which checks the entitlement.
    .filter((q): q is Question => !!q && isFreeCategory(q.category));
  return (
    <div className="mx-auto max-w-6xl px-1 sm:px-6 py-4 sm:py-8">
      <div>
        <Suspense fallback={<p className="py-10 text-center text-sm text-zinc-500 min-h-[150vh]">Ачааллаж байна…</p>}>
          <BrowseClient index={index} initialItems={firstPage} pool={pool} />
        </Suspense>
      </div>
    </div>
  );
}
