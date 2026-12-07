import { notFound } from "next/navigation";
import { getEdition, LEGACY_EDITION_ID } from "@/lib/catalog";
import { getDisplayPlan } from "@/lib/planPricesCache";
import { ownsEdition } from "@/lib/access";
import { userAccessScope } from "@/lib/entitlements";
import { auth } from "@/lib/auth";
import { loadQuestions } from "@/lib/questions";
import PlanCheckoutContent from "@/components/PlanCheckoutContent";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Эрх авах",
  description: "Сонгосон шалгалт, оны хувилбарын бүтэн эрх авах",
};

export default async function PlanPage({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  const plan = await getDisplayPlan(planId);
  if (!plan) notFound();
  const edition = getEdition(plan.editionId);
  if (!edition) notFound();
  const freeCount = edition.id === LEGACY_EDITION_ID ? loadQuestions().questions.filter((q) => q.category && edition.freeCategories.includes(q.category)).length : null;
  const session = await auth();
  const userId = (session?.user as unknown as { id?: string })?.id;
  let hasPaid = false;
  if (userId) {
    try {
      hasPaid = ownsEdition(edition.id, await userAccessScope(userId));
    } catch {}
  }
  return <PlanCheckoutContent plan={plan} edition={edition} freeCount={freeCount} authed={!!userId} hasPaid={hasPaid} />;
}
