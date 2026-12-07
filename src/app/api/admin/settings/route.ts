import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { EXAM_PLANS, getPlan } from "@/lib/catalog";
import { expireSharedMaintenance } from "@/lib/maintenanceCache";
import { PLAN_PRICES_TAG } from "@/lib/planPricesCache";
import { getMaintenance, getPlanPrices, MAX_PLAN_PRICE, MIN_PLAN_PRICE, setMaintenance, setPlanPrice } from "@/lib/settings";

export const dynamic = "force-dynamic";

async function snapshot() {
  const [maintenance, prices] = await Promise.all([getMaintenance(), getPlanPrices()]);
  return {
    maintenance,
    plans: EXAM_PLANS.map((plan) => ({ id: plan.id, title: plan.title, defaultPrice: plan.price, price: prices[plan.id] })),
    limits: { min: MIN_PLAN_PRICE, max: MAX_PLAN_PRICE },
  };
}

export async function GET() {
  const check = await requireAdmin();
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status });
  return NextResponse.json(await snapshot());
}

// Body: { maintenance: boolean } or { planId: string, price: number | null } (null = catalog default).
export async function PATCH(req: Request) {
  const check = await requireAdmin();
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status });
  let body: { maintenance?: unknown; planId?: unknown; price?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  if (typeof body.maintenance === "boolean") {
    await setMaintenance(body.maintenance);
    // The proxy reads a shared copy of the switch; drop it so every region asks Postgres again.
    await expireSharedMaintenance();
  } else if (typeof body.planId === "string") {
    if (!getPlan(body.planId)) return NextResponse.json({ error: "Төлөвлөгөө олдсонгүй" }, { status: 404 });
    const price = body.price;
    if (price !== null && (typeof price !== "number" || !Number.isInteger(price) || price < MIN_PLAN_PRICE || price > MAX_PLAN_PRICE)) {
      return NextResponse.json({ error: `Үнэ ${MIN_PLAN_PRICE}–${MAX_PLAN_PRICE}₮ хооронд бүхэл тоо байна` }, { status: 400 });
    }
    await setPlanPrice(body.planId, price as number | null);
    // Prices are rendered from the root layout into every (ISR) page, through the data cache.
    revalidateTag(PLAN_PRICES_TAG, { expire: 0 });
    revalidatePath("/", "layout");
  } else {
    return NextResponse.json({ error: "maintenance эсвэл planId + price шаардлагатай" }, { status: 400 });
  }
  return NextResponse.json(await snapshot());
}
