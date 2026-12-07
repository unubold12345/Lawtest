// Plan prices for pages that only show them. Read through the Next.js data cache, so drawing
// a page does not query Postgres; the admin settings route expires PLAN_PRICES_TAG when a
// price changes. Charging keeps reading Postgres directly (getEffectivePlan in settings.ts).
// Kept apart from settings.ts because the proxy imports that module.
import { unstable_cache } from "next/cache";
import { getPlan, type ExamPlan } from "./catalog";
import { defaultPlanPrices, loadPlanPriceOverrides, type PlanPrices } from "./settings";

export const PLAN_PRICES_TAG = "plan-prices";

const cachedOverrides = unstable_cache(loadPlanPriceOverrides, ["plan-price-overrides"], {
  tags: [PLAN_PRICES_TAG],
  revalidate: false,
});

// A failed read is not cached: the page shows catalog prices now and asks again next time.
export async function getDisplayPlanPrices(): Promise<PlanPrices> {
  try {
    return { ...defaultPlanPrices(), ...(await cachedOverrides()) };
  } catch (error) {
    console.error("[settings] plan prices unavailable, using catalog defaults", error);
    return defaultPlanPrices();
  }
}

// One plan at its displayed price, for pages. The amount charged is read again from Postgres
// when the invoice is created.
export async function getDisplayPlan(planId: string): Promise<ExamPlan | undefined> {
  const plan = getPlan(planId);
  if (!plan) return undefined;
  const prices = await getDisplayPlanPrices();
  return { ...plan, price: prices[plan.id] ?? plan.price };
}
