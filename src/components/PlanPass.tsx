import type { ReactNode } from "react";
import type { ExamEdition, ExamPlan } from "@/lib/catalog";
import { passSerif } from "@/lib/fonts";
import Seal from "@/components/Seal";

export const primaryButton = "flex min-h-12 w-full items-center justify-center rounded-full bg-indigo-600 px-5 text-center text-[15px] font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gradient-to-r dark:from-indigo-500 dark:to-violet-500 dark:hover:from-indigo-400 dark:hover:to-violet-400";
export const secondaryButton = "flex min-h-11 w-full items-center justify-center rounded-full border border-pass-edge px-5 text-center text-[14px] font-medium hover:bg-white/70 dark:hover:bg-white/5";

// A plan shown as an exam pass: the body lists what it opens, the tear-off stub holds the
// price (or the seal once owned) and the action. `wide` puts the stub beside the body from
// the sm breakpoint; otherwise it always sits below.
export default function PlanPass({ plan, edition, price, owned = false, wide = false, action, footnote, sealId }: {
  plan: Pick<ExamPlan, "id" | "title">;
  edition: ExamEdition;
  price: number;
  owned?: boolean;
  wide?: boolean;
  action?: ReactNode;
  footnote?: ReactNode;
  sealId?: string;
}) {
  const features = [
    `${edition.year} оны бүх ангиллын асуулт`,
    "Сэдэвчилсэн сорилго, жишиг шалгалт",
    "Зөв хариултаа хадгалах",
    "Шалгалтаа түр зогсоож, дараа үргэлжлүүлэх",
  ];
  return (
    <article className={`flex flex-col text-pass-ink ${wide ? "sm:flex-row" : ""}`}>
      <div className={`pass-paper pass-cut-b rounded-t-[22px] p-5 sm:p-7 ${wide ? "sm:pass-cut-r sm:flex-1 sm:rounded-tr-none sm:rounded-bl-[22px]" : ""}`}>
        <p className="text-[13px] text-pass-muted">{edition.examTitle}</p>
        <h2 className={`${passSerif} mt-1 text-[26px] leading-[1.15] sm:text-[30px]`}>{plan.title}</h2>
        <ul className={`mt-5 grid gap-2.5 text-[14px] leading-snug ${wide ? "sm:grid-cols-2 sm:gap-x-6 sm:gap-y-3" : ""}`}>
          {features.map((feature) => (
            <li key={feature} className="flex gap-2.5">
              <svg viewBox="0 0 16 16" aria-hidden="true" className="mt-[3px] h-3.5 w-3.5 shrink-0 text-seal">
                <path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>{feature}</span>
            </li>
          ))}
        </ul>
        {footnote && <div className="mt-5 text-[12.5px] leading-relaxed text-pass-muted">{footnote}</div>}
      </div>

      <div className={`pass-paper pass-cut-t flex flex-col justify-center rounded-b-[22px] border-t-2 border-dashed border-pass-edge p-5 sm:p-7 ${wide ? "sm:pass-cut-l sm:w-72 sm:shrink-0 sm:rounded-bl-none sm:rounded-tr-[22px] sm:border-t-0 sm:border-l-2" : ""}`}>
        {owned ? (
          <div className="flex items-center gap-4">
            <Seal id={sealId || `seal-${plan.id}`} className="h-20 w-20 shrink-0 text-seal" />
            <div>
              <p className="text-[15px] font-semibold">Эрх нээгдсэн</p>
              <p className="mt-0.5 text-[13px] text-pass-muted">Бүх ангилал танд нээлттэй.</p>
            </div>
          </div>
        ) : (
          <div>
            <p className={`${passSerif} text-[44px] leading-none tabular-nums sm:text-[50px]`}>
              {price.toLocaleString("mn-MN")}<span className="ml-1 text-[0.56em]">₮</span>
            </p>
            <p className="mt-2 text-[13px] text-pass-muted">Нэг удаа төлнө. Хугацаагүй.</p>
          </div>
        )}
        {action && <div className="mt-5">{action}</div>}
      </div>
    </article>
  );
}
