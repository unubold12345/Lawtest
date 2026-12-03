-- Full history of QPay invoices (additive; applied with `prisma db execute`).
CREATE TABLE IF NOT EXISTS "QPayInvoiceLog" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT,
    "senderInvoiceNo" TEXT,
    "requestId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "editionId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "receiverCode" TEXT,
    "status" TEXT NOT NULL DEFAULT 'CREATING',
    "paidAmount" INTEGER NOT NULL DEFAULT 0,
    "paymentId" TEXT,
    "paymentStatus" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "checkedAt" TIMESTAMP(3),
    CONSTRAINT "QPayInvoiceLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "QPayInvoiceLog_invoiceId_key" ON "QPayInvoiceLog"("invoiceId");
CREATE INDEX IF NOT EXISTS "QPayInvoiceLog_createdAt_idx" ON "QPayInvoiceLog"("createdAt");
CREATE INDEX IF NOT EXISTS "QPayInvoiceLog_status_createdAt_idx" ON "QPayInvoiceLog"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "QPayInvoiceLog_requestId_idx" ON "QPayInvoiceLog"("requestId");
CREATE INDEX IF NOT EXISTS "QPayInvoiceLog_userId_idx" ON "QPayInvoiceLog"("userId");

-- Backfill the invoice each existing QPay request currently points at. Only requests settled
-- by QPay (provider QPAY, approved, with a payment id) count as paid; the rest start UNPAID
-- and can be re-checked from the admin page.
INSERT INTO "QPayInvoiceLog" ("id", "invoiceId", "requestId", "userId", "planId", "editionId", "amount", "status", "paidAmount", "paymentId", "createdAt", "updatedAt", "paidAt")
SELECT
    'bf' || pr."id",
    pr."qpayInvoiceId",
    pr."id",
    pr."userId",
    pr."planId",
    pr."editionId",
    pr."amount",
    CASE WHEN pr."provider" = 'QPAY' AND pr."status" = 'APPROVED' AND pr."qpayPaymentId" IS NOT NULL THEN 'PAID' ELSE 'UNPAID' END,
    CASE WHEN pr."provider" = 'QPAY' AND pr."status" = 'APPROVED' AND pr."qpayPaymentId" IS NOT NULL THEN pr."amount" ELSE 0 END,
    pr."qpayPaymentId",
    COALESCE(to_timestamp(((pr."qpayInvoice"->>'createdAt')::bigint) / 1000.0), pr."createdAt"),
    CURRENT_TIMESTAMP,
    CASE WHEN pr."provider" = 'QPAY' AND pr."status" = 'APPROVED' AND pr."qpayPaymentId" IS NOT NULL THEN pr."decidedAt" ELSE NULL END
FROM "PaymentRequest" pr
WHERE pr."qpayInvoiceId" IS NOT NULL
ON CONFLICT ("invoiceId") DO NOTHING;
