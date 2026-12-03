import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requestUserId } from "@/lib/mobileAuth";
import { prisma } from "@/lib/prisma";
import { getEdition, LEGACY_PLAN_ID } from "@/lib/catalog";
import { getEffectivePlan } from "@/lib/settings";
import { hasEditionAccess } from "@/lib/access";
import { userAccessScope } from "@/lib/entitlements";
import { rateLimit } from "@/lib/rateLimit";
import { cancelInvoice, createInvoice, qpayConfigured, type QPayInvoice } from "@/lib/qpay";
import { settleQPayRequest } from "@/lib/payments";

// A stored QR is reused for this long, then replaced by a fresh invoice.
const INVOICE_REUSE_MS = 12 * 60 * 60 * 1000;

type StoredInvoice = QPayInvoice & { createdAt: number };

function callbackBase(req: Request) {
  return (process.env.QPAY_CALLBACK_BASE_URL || process.env.AUTH_URL || new URL(req.url).origin).replace(/\/+$/, "");
}

function invoiceResponse(requestId: string, amount: number, inv: StoredInvoice) {
  return NextResponse.json({
    requestId, amount, status: "PENDING",
    invoice: { qrImage: inv.qrImage, qrText: inv.qrText, shortUrl: inv.shortUrl, urls: inv.urls },
  });
}

// Creates (or reuses) a QPay invoice for the plan and returns its QR + bank deeplinks.
export async function POST(req: Request) {
  if (!qpayConfigured()) return NextResponse.json({ error: "QPay төлбөр түр ажиллахгүй байна" }, { status: 503 });
  const userId = await requestUserId(req);
  if (!userId) return NextResponse.json({ error: "Нэвтрэх шаардлагатай" }, { status: 401 });
  if (!rateLimit(`qpay-invoice:${userId}`, 6, 60_000)) {
    return NextResponse.json({ error: "Хэт олон хүсэлт. Түр хүлээгээд дахин оролдоно уу." }, { status: 429 });
  }
  let planId = LEGACY_PLAN_ID;
  try {
    const body = await req.json();
    if (typeof body?.planId === "string") planId = body.planId;
  } catch {}
  const plan = await getEffectivePlan(planId);
  if (!plan) return NextResponse.json({ error: "Төлөвлөгөө олдсонгүй" }, { status: 404 });
  if (hasEditionAccess(plan.editionId, await userAccessScope(userId))) return NextResponse.json({ paid: true });

  const pendingKey = `${userId}:${plan.editionId}`;
  let request = await prisma.paymentRequest.findUnique({ where: { pendingKey } });
  if (!request) {
    try {
      request = await prisma.paymentRequest.create({ data: {
        userId, planId: plan.id, editionId: plan.editionId, amount: plan.price, pendingKey, provider: "QPAY",
      } });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
      request = await prisma.paymentRequest.findUnique({ where: { pendingKey } });
      if (!request) return NextResponse.json({ error: "Дахин оролдоно уу" }, { status: 409 });
    }
  }

  // A QPay request follows the current (admin-set) price; a manual bank-transfer claim keeps
  // the amount the user said they transferred.
  const amount = request.provider === "QPAY" ? plan.price : request.amount;
  const stored = request.qpayInvoice as StoredInvoice | null;
  if (request.qpayInvoiceId && stored) {
    if (request.amount === amount && Date.now() - stored.createdAt < INVOICE_REUSE_MS) return invoiceResponse(request.id, request.amount, stored);
    // The old QR may have been paid just now — settle it before replacing it.
    try {
      if ((await settleQPayRequest(request.id)).status === "APPROVED") return NextResponse.json({ paid: true });
    } catch {}
  }

  let invoice: QPayInvoice;
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { phone: true } });
    invoice = await createInvoice({
      senderInvoiceNo: `${request.id}-${Date.now().toString(36)}`,
      receiverCode: user?.phone || userId,
      description: `Lexlab · ${getEdition(plan.editionId)?.title || plan.editionId} · ${plan.title}`,
      amount,
      callbackUrl: `${callbackBase(req)}/api/payments/qpay/callback?rid=${encodeURIComponent(request.id)}`,
    });
  } catch (error) {
    console.error("[qpay] invoice create failed", error);
    return NextResponse.json({ error: "QPay нэхэмжлэх үүсгэж чадсангүй. Дахин оролдоно уу." }, { status: 502 });
  }

  const next: StoredInvoice = { ...invoice, createdAt: Date.now() };
  // Optimistic swap: if a parallel call already stored another invoice, keep that one.
  const swapped = await prisma.paymentRequest.updateMany({
    where: { id: request.id, status: "PENDING", qpayInvoiceId: request.qpayInvoiceId },
    data: { amount, qpayInvoiceId: invoice.invoiceId, qpayInvoice: next as unknown as Prisma.InputJsonValue },
  });
  if (!swapped.count) {
    void cancelInvoice(invoice.invoiceId).catch(() => {});
    const current = await prisma.paymentRequest.findUnique({ where: { id: request.id } });
    if (current?.status === "APPROVED") return NextResponse.json({ paid: true });
    const cur = current?.qpayInvoice as StoredInvoice | null;
    if (current && cur) return invoiceResponse(current.id, current.amount, cur);
    return NextResponse.json({ error: "Дахин оролдоно уу" }, { status: 409 });
  }
  if (request.qpayInvoiceId) void cancelInvoice(request.qpayInvoiceId).catch(() => {});
  return invoiceResponse(request.id, amount, next);
}
