-- QPay V2 invoices ride on PaymentRequest; existing manual requests stay MANUAL.
ALTER TABLE "PaymentRequest"
  ADD COLUMN "provider" TEXT NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "qpayInvoiceId" TEXT,
  ADD COLUMN "qpayInvoice" JSONB,
  ADD COLUMN "qpayPaymentId" TEXT;

CREATE UNIQUE INDEX "PaymentRequest_qpayInvoiceId_key" ON "PaymentRequest"("qpayInvoiceId");
