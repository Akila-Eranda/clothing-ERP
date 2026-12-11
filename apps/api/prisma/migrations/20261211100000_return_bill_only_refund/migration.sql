-- Voiding a bill that has Demo / bill-only lines refunds their value too. Those lines have no catalogue
-- variant, so they cannot be ReturnItem rows; the refunded part is recorded on the return itself.
ALTER TABLE "returns" ADD COLUMN IF NOT EXISTS "billOnlyRefund" DOUBLE PRECISION NOT NULL DEFAULT 0;
