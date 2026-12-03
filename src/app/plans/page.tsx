import { PlanLink } from "@/components/PlansProvider";
import PlanPass, { primaryButton } from "@/components/PlanPass";
import { auth } from "@/lib/auth";
import { EXAM_PLANS, getEdition } from "@/lib/catalog";
import { ownsEdition } from "@/lib/access";
import { userAccessScope } from "@/lib/entitlements";
import { getPlanPrices } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Төлөвлөгөө, үнэ" };

export default async function PlansPage() {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  const access = userId ? await userAccessScope(userId) : {};
  const prices = await getPlanPrices();
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-16">
      <h1 className="text-[28px] font-extrabold tracking-tight sm:text-4xl">Төлөвлөгөө, үнэ</h1>
      <p className="mt-3 max-w-xl text-[15px] leading-7 text-zinc-600 dark:text-zinc-400">
        Эрх бүр нэг шалгалтын нэг оны хувилбарт үйлчилнэ. Нэг удаа төлөөд хугацаагүй ашиглана.
      </p>

      <div className="mt-8 grid gap-6 sm:mt-10">
        {EXAM_PLANS.map((plan) => {
          const edition = getEdition(plan.editionId)!;
          const owned = ownsEdition(edition.id, access);
          return (
            <PlanPass
              key={plan.id}
              wide
              plan={plan}
              edition={edition}
              price={prices[plan.id] ?? plan.price}
              owned={owned}
              sealId={`plans-${plan.id}`}
              action={
                <PlanLink href={owned ? edition.href : `/plans/${plan.id}`} className={primaryButton}>
                  {owned ? "Бэлтгэл рүү орох" : "Эрх авах"}
                </PlanLink>
              }
            />
          );
        })}
      </div>

      <div className="mt-8 grid gap-3 text-[14px] leading-6 text-zinc-600 sm:grid-cols-2 sm:gap-6 dark:text-zinc-400">
        <p>
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">Төлбөр.</span> QPay-ээр Хаан банк, Голомт, ХасБанк зэрэг банкны апп болон хэтэвчээр төлнө. Төлбөр ормогц эрх шууд нээгдэнэ.
        </p>
        <p>
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">Өмнөх эрх.</span> Өмнө авсан Lexlab эрх Хуульчийн шалгалтын 2026 хувилбарт хэвээр үйлчилнэ.
        </p>
      </div>
    </div>
  );
}
