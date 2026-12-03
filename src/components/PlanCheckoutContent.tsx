import Link from "next/link";
import type { ExamPlan, ExamEdition } from "@/lib/catalog";
import PlanPass, { primaryButton, secondaryButton } from "@/components/PlanPass";
import QPayCheckout from "@/components/QPayCheckout";

export default function PlanCheckoutContent({ plan, edition, freeCount, authed, hasPaid, onPaid }: {
  plan: ExamPlan;
  edition: ExamEdition;
  freeCount: number | null;
  authed: boolean;
  hasPaid: boolean;
  onPaid?: () => void;
}) {
  if (hasPaid) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="text-[26px] font-extrabold tracking-tight sm:text-3xl">Таны эрх</h1>
        <p className="mt-2 text-[15px] text-zinc-600 dark:text-zinc-400">{edition.title} хувилбарын бүх ангилал, шалгалт танд нээлттэй.</p>
        <div className="mt-6">
          <PlanPass
            wide
            owned
            plan={plan}
            edition={edition}
            price={plan.price}
            sealId={`owned-${plan.id}`}
            action={
              <div className="grid gap-2">
                <Link href={`${edition.href}/browse`} className={primaryButton}>Бүх сорилго</Link>
                <Link href={`${edition.href}/quiz`} className={secondaryButton}>Шалгалт өгөх</Link>
              </div>
            }
          />
        </div>
      </div>
    );
  }

  const free = edition.freeCategories.join(", ");
  return (
    <div className="mx-auto max-w-5xl px-3 py-6 sm:px-6 sm:py-10">
      <div className="px-1">
        <h1 className="text-[26px] font-extrabold tracking-tight sm:text-3xl">Эрх авах</h1>
        <p className="mt-2 text-[15px] text-zinc-600 dark:text-zinc-400">{edition.title} хувилбарын бүх сорилго, шалгалтыг нээнэ.</p>
      </div>

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-8">
        <PlanPass
          plan={plan}
          edition={edition}
          price={plan.price}
          footnote={
            <>
              {free && <p>Одоо үнэгүй: {free}{freeCount !== null && ` (${freeCount} сорилго)`}.</p>}
              <p className={free ? "mt-1" : ""}>Зөвхөн энэ хувилбарт үйлчилнэ. Бусад шалгалт, шинэ оны хувилбар тусдаа.</p>
            </>
          }
        />

        <section aria-labelledby="qpay-title" className="rounded-[22px] border border-zinc-200 bg-white p-5 sm:p-7 dark:border-white/10 dark:bg-white/[0.03]">
          <h2 id="qpay-title" className="text-[18px] font-bold tracking-tight">QPay-ээр төлөх</h2>
          <p className="mt-1 text-[14px] leading-6 text-zinc-600 dark:text-zinc-400">Хаан банк, Голомт, ХасБанк зэрэг банкны апп болон хэтэвчээр төлнө.</p>
          <div className="mt-5">
            <QPayCheckout planId={plan.id} amount={plan.price} authed={authed} onPaid={onPaid} />
          </div>
        </section>
      </div>
    </div>
  );
}
