import "server-only";
import type { PaymentRequest, Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { getEdition, LEGACY_EDITION_ID } from "./catalog";
import { checkInvoicePayment, type QPayPaymentCheck } from "./qpay";
import { notifyAdmin } from "./notify";
import { extraPayments } from "./doublePayment";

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

function requestStatus(request: Pick<PaymentRequest, "status">): SettleResult {
  return { status: request.status === "APPROVED" ? "APPROVED" : request.status === "REJECTED" ? "REJECTED" : "PENDING" };
}

// Stores what QPay said about one invoice in the invoice log (paid, failed, amounts, ids).
async function recordInvoiceCheck(invoiceId: string, amount: number, check: QPayPaymentCheck) {
  const now = new Date();
  const paidInFull = check.paidAmount > 0 && check.paidAmount >= amount;
  const failed = check.paidAmount === 0 && check.statuses.includes("FAILED");
  const paymentStatus = check.statuses.includes("PAID") ? "PAID" : check.statuses.includes("FAILED") ? "FAILED" : check.statuses[0] ?? null;
  await prisma.qPayInvoiceLog.updateMany({
    where: { invoiceId },
    data: { checkedAt: now, paidAmount: check.paidAmount, paymentStatus, ...(check.paid[0] ? { paymentId: check.paid[0].paymentId } : {}) },
  });
  if (paidInFull) {
    await prisma.qPayInvoiceLog.updateMany({ where: { invoiceId, status: { not: "PAID" } }, data: { status: "PAID", paidAt: now } });
  } else if (failed) {
    await prisma.qPayInvoiceLog.updateMany({ where: { invoiceId, status: { in: ["CREATING", "UNPAID"] } }, data: { status: "FAILED" } });
  }
}

// Approves the request and grants access exactly once: the PENDING/REJECTED→APPROVED update is atomic.
async function approveRequest(request: PaymentRequest, paymentId: string | null) {
  const approved = await prisma.$transaction(async (tx) => {
    // Money received wins over an earlier admin rejection of the same request.
    const updated = await tx.paymentRequest.updateMany({
      where: { id: request.id, status: { in: ["PENDING", "REJECTED"] } },
      data: { status: "APPROVED", decidedAt: new Date(), pendingKey: null, qpayPaymentId: paymentId },
    });
    if (!updated.count) return false;
    await grantEntitlement(tx, request);
    return true;
  });
  if (approved) {
    const user = await prisma.user.findUnique({ where: { id: request.userId }, select: { phone: true, email: true } });
    await notifyAdmin(`✅ QPay · ${getEdition(request.editionId)?.title || request.editionId} · ${request.amount}₮ · ${user?.phone || user?.email || request.userId}`);
  }
  return approved;
}

// Tells the admin about money that arrived on top of the payment that opened access (an old QR
// paid after it was replaced, or one invoice paid twice) so it can be refunded. Access is not
// granted again. Never throws: an alert must not turn a settled payment into an error.
async function alertExtraPayments(request: PaymentRequest, invoiceId: string, paid: QPayPaymentCheck["paid"], approvedWith: string | null | undefined) {
  try {
    let accepted: string | null = approvedWith ?? null;
    if (approvedWith === undefined) {
      const current = await prisma.paymentRequest.findUnique({ where: { id: request.id }, select: { status: true, qpayPaymentId: true } });
      if (current?.status !== "APPROVED") return;
      accepted = current.qpayPaymentId;
    }
    const extra = extraPayments(paid, accepted);
    if (!extra.length) return;
    const user = await prisma.user.findUnique({ where: { id: request.userId }, select: { phone: true, email: true } });
    await notifyAdmin([
      "⚠️ QPay давхар төлбөр — буцаалт шаардлагатай эсэхийг шалгана уу",
      `${getEdition(request.editionId)?.title || request.editionId} · ${extra.reduce((sum, p) => sum + p.amount, 0)}₮ · ${user?.phone || user?.email || request.userId}`,
      `Нэхэмжлэх: ${invoiceId}`,
      `Төлбөр: ${extra.map((p) => p.paymentId).join(", ")}`,
    ].join("\n"));
  } catch (error) {
    console.error("[qpay] duplicate payment alert failed", invoiceId, error);
  }
}

// Asks QPay about one invoice, logs the answer and, if it was paid in full (for that invoice's
// own amount), approves its request. Never trusts the caller: QPay's answer decides.
async function settleInvoice(invoiceId: string, amount: number, requestId: string): Promise<SettleResult> {
  const check = await checkInvoicePayment(invoiceId);
  try {
    await recordInvoiceCheck(invoiceId, amount, check);
  } catch (error) {
    console.error("[qpay] invoice log update failed", invoiceId, error); // never block granting on the log
  }
  const request = await prisma.paymentRequest.findUnique({ where: { id: requestId } });
  if (!request) return { status: "NOT_FOUND" };
  if (amount <= 0 || check.paidAmount < amount) return requestStatus(request);
  const paymentId = check.paid[0]?.paymentId ?? null;
  const approved = await approveRequest(request, paymentId);
  // Approved here: only further payments on this invoice are extra. Already approved: compare
  // with the payment stored on the request (a retried callback for it is not a duplicate).
  await alertExtraPayments(request, invoiceId, check.paid, approved ? paymentId : undefined);
  return { status: "APPROVED" };
}

// Settles the invoice a request currently points at (client "check" button, invoice replacement,
// callbacks from invoices created before the log existed).
export async function settleQPayRequest(requestId: string): Promise<SettleResult> {
  const found = await prisma.paymentRequest.findUnique({ where: { id: requestId } });
  if (!found || !found.qpayInvoiceId) return { status: "NOT_FOUND" };
  if (found.status === "APPROVED") return { status: "APPROVED" };
  return settleInvoice(found.qpayInvoiceId, found.amount, found.id);
}

// Settles one logged invoice, including replaced ones (callback with iid, admin "Шалгах").
export async function settleLoggedInvoice(logId: string, requestId?: string): Promise<SettleResult> {
  const log = await prisma.qPayInvoiceLog.findUnique({ where: { id: logId } });
  if (!log || !log.invoiceId || (requestId && log.requestId !== requestId)) return { status: "NOT_FOUND" };
  if (log.status === "PAID") {
    const request = await prisma.paymentRequest.findUnique({ where: { id: log.requestId }, select: { status: true } });
    if (request?.status === "APPROVED") return { status: "APPROVED" };
  }
  return settleInvoice(log.invoiceId, log.amount, log.requestId);
}
