import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requestUserId } from "@/lib/mobileAuth";
import { prisma } from "@/lib/prisma";
import { notifyAdmin } from "@/lib/notify";
import { getPlan, getEdition, LEGACY_PLAN_ID } from "@/lib/catalog";
import { getEffectivePlan } from "@/lib/settings";
import { getDisplayPlan } from "@/lib/planPricesCache";
import { ownsEdition } from "@/lib/access";
import { userAccessScope } from "@/lib/entitlements";

export async function GET(req: Request) {
  const userId = await requestUserId(req);
  if (!userId) return NextResponse.json({ error: "Нэвтрэх шаардлагатай" }, { status: 401 });
  const plan = getPlan(new URL(req.url).searchParams.get("planId") || LEGACY_PLAN_ID);
  if (!plan) return NextResponse.json({ error: "Төлөвлөгөө олдсонгүй" }, { status: 404 });
  const hasPaid = ownsEdition(plan.editionId, await userAccessScope(userId));
  const request = await prisma.paymentRequest.findFirst({
    where: { userId, editionId: plan.editionId }, orderBy: { createdAt: "desc" },
    select: { id: true, status: true, createdAt: true, planId: true, editionId: true, amount: true, provider: true },
  });
  // The current (admin-set) price, for clients that cannot read it from the page (mobile app).
  const price = (await getDisplayPlan(plan.id))?.price ?? plan.price;
  return NextResponse.json({ hasPaid, request, planId: plan.id, editionId: plan.editionId, price });
}

export async function POST(req: Request) {
  const userId = await requestUserId(req);
  if (!userId) return NextResponse.json({ error: "Нэвтрэх шаардлагатай" }, { status: 401 });
  let planId = LEGACY_PLAN_ID;
  const raw = await req.text();
  if (raw.trim()) {
    try {
      const body = JSON.parse(raw);
      if (typeof body?.planId !== "string") throw new Error();
      planId = body.planId;
    } catch { return NextResponse.json({ error: "Invalid payment request" }, { status: 400 }); }
  }
  const plan = await getEffectivePlan(planId); // admin-set price, snapshotted on the request
  if (!plan) return NextResponse.json({ error: "Төлөвлөгөө олдсонгүй" }, { status: 404 });
  if (ownsEdition(plan.editionId, await userAccessScope(userId))) return NextResponse.json({ paid: true });
  const existing = await prisma.paymentRequest.findFirst({
    where: { userId, editionId: plan.editionId, status: "PENDING" }, orderBy: { createdAt: "desc" },
  });
  if (existing) {
    // Started a QPay QR but paid by bank transfer: hand it to the admin queue.
    if (existing.provider === "QPAY") {
      const moved = await prisma.paymentRequest.updateMany({ where: { id: existing.id, status: "PENDING", provider: "QPAY" }, data: { provider: "MANUAL" } });
      if (moved.count) {
        const user = await prisma.user.findUnique({ where: { id: userId }, select: { phone: true, email: true } });
        await notifyAdmin(`💰 ${getEdition(plan.editionId)!.title} · ${existing.amount}₮ · ${user?.phone || user?.email || userId}`);
      }
    }
    return NextResponse.json({ request: existing });
  }
  let request;
  try {
    request = await prisma.paymentRequest.create({ data: {
      userId, planId: plan.id, editionId: plan.editionId, amount: plan.price,
      pendingKey: `${userId}:${plan.editionId}`,
    } });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    request = await prisma.paymentRequest.findUnique({ where: { pendingKey: `${userId}:${plan.editionId}` } });
    return NextResponse.json({ request });
  }
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { phone: true, email: true } });
  await notifyAdmin(`💰 ${getEdition(plan.editionId)!.title} · ${plan.price}₮ · ${user?.phone || user?.email || userId}`);
  return NextResponse.json({ request });
}
