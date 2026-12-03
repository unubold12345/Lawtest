-- PaymentRequest.updatedAt: cursor for the Lacerta payments feed (GET /api/lacerta/payments).
-- Adds and backfills the column only once, so re-running this file is safe.
-- Apply with: npx prisma db execute --file <this file> --schema prisma/schema.prisma
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_name = 'PaymentRequest' AND column_name = 'updatedAt') THEN
    ALTER TABLE "PaymentRequest" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
    UPDATE "PaymentRequest" SET "updatedAt" = COALESCE("decidedAt", "createdAt");
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "PaymentRequest_updatedAt_id_idx" ON "PaymentRequest"("updatedAt", "id");
