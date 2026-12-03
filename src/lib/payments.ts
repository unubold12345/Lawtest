import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { getEdition, LEGACY_EDITION_ID } from "./catalog";
import { checkInvoicePayment } from "./qpay";
import { notifyAdmin } from "./notify";

type GrantTarget = { userId: string; editionId: string; planId: string };

// Opens the edition recorded on the request (never the current catalog price/plan).
export async function grantEntitlement(tx: Prisma.TransactionClient, found: GrantTarget) {
  await tx.examEntitlement.upsert({
    where: { userId_editionId: { userId: found.userId, editionId: found.editionId } },
    create: { userId: found.userId, editionId: found.editionId, planId: found.planId }, update: {},
  });
  if (found.editionId === LEGACY_EDITION_ID) {
    await tx.user.update({ where: { id: found.userId }, data: { paidAt: new Date() } });
  }
  await tx.announcement.create({ data: {
    body: `${getEdition(found.editionId)?.title || found.editionId} — таны эрх амжилттай нээгдлээ.`,
    recipients: { connect: [{ id: found.userId }] },
  } });
}

export type SettleResult = { status: "APPROVED" | "PENDING" | "REJECTED" | "NOT_FOUND" };

// Asks QPay whether the request's invoice is paid and, if so, grants access exactly once.
// Safe to call from the callback, client polling and retries: the PENDING→APPROVED update is atomic.
export async function settleQPayRequest(requestId: string): Promise<SettleResult> {
  const found = await prisma.paymentRequest.findUnique({ where: { id: requestId } });
  if (!found || !found.qpayInvoiceId) return { status: "NOT_FOUND" };
  if (found.status === "APPROVED") return { status: "APPROVED" };

  const check = await checkInvoicePayment(found.qpayInvoiceId);
  if (check.paidAmount < found.amount) return { status: found.status === "REJECTED" ? "REJECTED" : "PENDING" };

  const approved = await prisma.$transaction(async (tx) => {
    // Money received wins over an earlier admin rejection of the same QPay invoice.
    const updated = await tx.paymentRequest.updateMany({
      where: { id: found.id, status: { in: ["PENDING", "REJECTED"] } },
      data: { status: "APPROVED", decidedAt: new Date(), pendingKey: null, qpayPaymentId: check.paid[0]?.paymentId ?? null },
    });
    if (!updated.count) return false;
    await grantEntitlement(tx, found);
    return true;
  });
  if (approved) {
    const user = await prisma.user.findUnique({ where: { id: found.userId }, select: { phone: true, email: true } });
    await notifyAdmin(`✅ QPay · ${getEdition(found.editionId)?.title || found.editionId} · ${found.amount}₮ · ${user?.phone || user?.email || found.userId}`);
  }
  return { status: "APPROVED" };
}
