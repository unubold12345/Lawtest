import Link from "next/link";
import { LAWYER_2026_PATH } from "@/lib/catalog";
import { CASE_BRANCHES, caseExcerpt, loadCases } from "@/lib/cases";

export const dynamic = "force-static";

export default function CasesPage() {
  const cases = loadCases();
  const years = [...new Set(cases.map((c) => c.year))];
  return <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
    <header className="space-y-2">
      <h1 className="text-2xl font-bold">Кейс бодлого</h1>
      <p className="max-w-3xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
        Хуульчийн мэргэжлийн шалгалтын хоёр дахь хэсэг: захиргааны, иргэний, эрүүгийн эрх зүйн
        3 бодлого, тус бүр 20 оноо, 150 минут. Энд өмнөх жилүүдийн албан ёсны бодлогыг
        Монголын Хуульчдын Холбооны жишиг бодолт, онооны хуваарилалтын хамт орууллаа.
        Эхлээд өөрөө бодоод, дараа нь жишиг бодолтыг нээж харьцуулаарай.
      </p>
    </header>
    {years.map((year) => <section key={year} aria-labelledby={`y${year}`} className="space-y-3">
      <h2 id={`y${year}`} className="text-lg font-semibold">{year} оны шалгалт</h2>
      <div className="grid gap-3 md:grid-cols-3">
        {cases.filter((c) => c.year === year).map((c) =>
          <Link key={c.branch} href={`${LAWYER_2026_PATH}/cases/${c.year}/${c.branch}`} prefetch={false}
            className="group flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-4 transition-colors hover:border-indigo-300 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-indigo-400/40">
            <span className="flex items-center justify-between text-xs font-semibold text-indigo-600 dark:text-indigo-300">
              {CASE_BRANCHES[c.branch].label}<span className="text-zinc-400">20 оноо</span>
            </span>
            <span className="line-clamp-4 text-sm leading-6 text-zinc-700 dark:text-zinc-300">{caseExcerpt(c)}</span>
            <span className="mt-auto text-sm font-medium text-indigo-600 group-hover:underline dark:text-indigo-300">Бодох →</span>
          </Link>)}
      </div>
    </section>)}
    <p className="text-xs leading-5 text-zinc-500">
      Эх сурвалж: Монголын Хуульчдын Холбоо (mglbar.mn), шалгалтын дүнгийн мэдээнд нийтэлсэн бодлого, бодолт.
      2022 болон түүнээс өмнөх онуудын бодолт одоогоор нээлттэй эх сурвалжид байхгүй байна.
    </p>
  </div>;
}
