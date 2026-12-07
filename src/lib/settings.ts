// Admin-editable runtime settings stored in AppSetting.
// No "server-only" import: the proxy (Node runtime) reads the maintenance flag through this module.
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { EXAM_PLANS, getPlan, type ExamPlan } from "./catalog";

const MAINTENANCE_KEY = "maintenance";
const PRICE_PREFIX = "planPrice:";

export const MIN_PLAN_PRICE = 1;
export const MAX_PLAN_PRICE = 10_000_000;

export type PlanPrices = Record<string, number>;

export function defaultPlanPrices(): PlanPrices {
  return Object.fromEntries(EXAM_PLANS.map((plan) => [plan.id, plan.price]));
}

function readPrice(value: Prisma.JsonValue): number | null {
  const price = (value as { price?: unknown } | null)?.price;
  return typeof price === "number" && Number.isInteger(price) && price >= MIN_PLAN_PRICE && price <= MAX_PLAN_PRICE ? price : null;
}

export async function getMaintenance(): Promise<boolean> {
  const row = await prisma.appSetting.findUnique({ where: { key: MAINTENANCE_KEY } });
  return (row?.value as { enabled?: unknown } | null)?.enabled === true;
}

export async function setMaintenance(enabled: boolean): Promise<void> {
  await prisma.appSetting.upsert({
    where: { key: MAINTENANCE_KEY },
    create: { key: MAINTENANCE_KEY, value: { enabled } },
    update: { value: { enabled } },
  });
}

// Current price per plan: admin override if set, otherwise the catalog default.
// Falls back to catalog prices if the database is unreachable (e.g. during a build).
export async function getPlanPrices(): Promise<PlanPrices> {
  try {
    return { ...defaultPlanPrices(), ...(await loadPlanPriceOverrides()) };
  } catch (error) {
    console.error("[settings] plan prices unavailable, using catalog defaults", error);
    return defaultPlanPrices();
  }
}

// Admin-set prices only, straight from Postgres. Throws when the database is unreachable.
export async function loadPlanPriceOverrides(): Promise<PlanPrices> {
  const known = defaultPlanPrices();
  const overrides: PlanPrices = {};
  const rows = await prisma.appSetting.findMany({ where: { key: { startsWith: PRICE_PREFIX } } });
  for (const row of rows) {
    const planId = row.key.slice(PRICE_PREFIX.length);
    const price = readPrice(row.value);
    if (planId in known && price !== null) overrides[planId] = price;
  }
  return overrides;
}

// The plan as it is sold right now. Always use this (not getPlan) when charging.
export async function getEffectivePlan(planId: string): Promise<ExamPlan | undefined> {
  const plan = getPlan(planId);
  if (!plan) return undefined;
  const prices = await getPlanPrices();
  return { ...plan, price: prices[plan.id] ?? plan.price };
}

// price === null restores the catalog default.
export async function setPlanPrice(planId: string, price: number | null): Promise<void> {
  const key = `${PRICE_PREFIX}${planId}`;
  if (price === null) {
    await prisma.appSetting.deleteMany({ where: { key } });
    return;
  }
  await prisma.appSetting.upsert({ where: { key }, create: { key, value: { price } }, update: { value: { price } } });
}
