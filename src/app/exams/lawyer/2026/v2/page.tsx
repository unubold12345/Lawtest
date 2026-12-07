import type { Metadata } from "next";
import { Suspense } from "react";
import { buildIndex } from "@/lib/questionIndexServer";
import { refreshOverrides } from "@/lib/questionOverrides";
import StudyClient from "@/components/StudyClient";

export const revalidate = false;

export const metadata: Metadata = {
  title: "v2",
  description:
    "Шалгалтад бэлдэх сурах горим — асуулт бүрийн хариуг шууд шалгаж, алдсанаа давтаж бэхжүүлэх, явцаа хянах.",
};

export default async function V2Page() {
  await refreshOverrides(true);
  const index = buildIndex();
  if (index.total === 0) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-10">
        <p className="rounded-xl border border-zinc-200 bg-white p-4 text-sm dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300">
          Сурах сорилго алга. data/ хавтсыг шалгана уу.
        </p>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-6xl px-1 sm:px-6 py-6 sm:py-8">
      <Suspense fallback={<p className="py-10 text-center text-sm text-zinc-500 min-h-[100vh]">Ачааллаж байна…</p>}>
        <StudyClient index={index} />
      </Suspense>
    </div>
  );
}
