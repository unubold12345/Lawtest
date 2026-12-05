// Sales records must outlive the account. Deleting a user cascades to their PaymentRequest rows,
// and the QPay merchant contract (8.4) keeps contract-related records for 5 years after it ends.
// No "server-only" import: scripts/delete-user.ts uses this too.
import type { Prisma } from "@prisma/client";

export const PAYMENT_RECORDS_KEPT = "Төлбөр төлсөн хэрэглэгчийг устгах боломжгүй: төлбөрийн бүртгэлийг хадгалах шаардлагатай.";

// True when the user has paid for something: an approved request (QPay or manual) or a paid invoice.
export async function hasPaymentRecords(db: Prisma.TransactionClient, userId: string): Promise<boolean> {
  const [approved, paidInvoices] = await Promise.all([
    db.paymentRequest.count({ where: { userId, status: "APPROVED" } }),
    db.qPayInvoiceLog.count({ where: { userId, status: "PAID" } }),
  ]);
  return approved + paidInvoices > 0;
}
