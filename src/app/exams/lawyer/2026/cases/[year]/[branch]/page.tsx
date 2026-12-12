import Link from "next/link";
import { notFound } from "next/navigation";
import { LAWYER_2026_PATH } from "@/lib/catalog";
import { CASE_BRANCHES, getCase, loadCases } from "@/lib/cases";
import CaseMarkdown from "@/components/CaseMarkdown";
import CaseDraft from "@/components/CaseDraft";

export const dynamicParams = false;

export function generateStaticParams() {
  return loadCases().map((c) => ({ year: String(c.year), branch: c.branch }));
}

export async function generateMetadata({ params }: PageProps<"/exams/lawyer/2026/cases/[year]/[branch]">) {
  const { year, branch } = await params;
  const c = getCase(Number(year), branch);
  return { title: c ? `${c.year} · ${CASE_BRANCHES[c.branch].label} — кейс бодлого` : "Кейс бодлого" };
}

const panel = "rounded-xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-white/10 dark:bg-white/[0.03]";
const summary = "flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-base font-semibold [&::-webkit-details-marker]:hidden";

export default async function CasePage({ params }: PageProps<"/exams/lawyer/2026/cases/[year]/[branch]">) {
  const { year, branch } = await params;
  const c = getCase(Number(year), branch);
  if (!c) notFound();
  const all = loadCases();
  const index = all.indexOf(c);
  const prev = all[index - 1];
  const next = all[index + 1];
  const href = (x: typeof c) => `${LAWYER_2026_PATH}/cases/${x.year}/${x.branch}`;
  const chevron = <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>;

  return <article className="mx-auto max-w-4xl space-y-4 px-4 py-6 sm:px-6 sm:py-8">
    <nav aria-label="Замчлал" className="text-xs text-zinc-500">
      <Link href={`${LAWYER_2026_PATH}/cases`} className="hover:underline">Кейс бодлого</Link> / {c.year}
    </nav>
    <header className="space-y-1">
      <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">{c.year} оны шалгалт · 20 оноо · 150 минут</p>
      <h1 className="text-2xl font-bold">{CASE_BRANCHES[c.branch].label}н бодлого</h1>
    </header>

    <section aria-labelledby="problem" className={panel}>
      <h2 id="problem" className="mb-3 text-base font-semibold">Бодлогын нөхцөл</h2>
      <CaseMarkdown source={c.problem} />
    </section>

    <section className={panel}><CaseDraft id={`${c.year}-${c.branch}`} /></section>

    <details className={`group ${panel}`}>
      <summary className={summary}>Жишиг бодолтыг харах{chevron}</summary>
      <div className="mt-4 border-t border-zinc-200 pt-4 dark:border-white/10"><CaseMarkdown source={c.solution} /></div>
    </details>

    {c.scoring && <details className={`group ${panel}`}>
      <summary className={summary}>Онооны хуваарилалт{chevron}</summary>
      <div className="mt-4 border-t border-zinc-200 pt-4 dark:border-white/10"><CaseMarkdown source={c.scoring} /></div>
    </details>}

    <p className="text-xs leading-5 text-zinc-500">
      Эх сурвалж: Монголын Хуульчдын Холбоо, <a href={c.pageUrl} target="_blank" rel="noopener noreferrer" className="underline">{c.year} оны шалгалтын дүнгийн мэдээ</a>
      {c.fileUrl && <> · <a href={c.fileUrl} target="_blank" rel="noopener noreferrer" className="underline">эх файл</a></>}.
      Текстийг эх файлаас хөрвүүлсэн тул зөрүү гарвал эх файлыг баримтална уу.
    </p>

    <nav aria-label="Бусад бодлого" className="flex flex-wrap justify-between gap-3 pt-2 text-sm">
      {prev ? <Link href={href(prev)} prefetch={false} className="text-indigo-600 hover:underline dark:text-indigo-300">← {prev.year} · {CASE_BRANCHES[prev.branch].short}</Link> : <span />}
      {next ? <Link href={href(next)} prefetch={false} className="text-indigo-600 hover:underline dark:text-indigo-300">{next.year} · {CASE_BRANCHES[next.branch].short} →</Link> : <span />}
    </nav>
  </article>;
}
