-- Stock take (cycle count): fractional variances for weighed goods, blind counts, per-category counts,
-- an explicit "counted" flag and the unit cost at the start of the count (to value the variance).
-- All additive; the only type change widens INTEGER -> DOUBLE PRECISION.
ALTER TABLE "stock_count_sessions" ADD COLUMN IF NOT EXISTS "blind" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "stock_count_sessions" ADD COLUMN IF NOT EXISTS "categoryId" TEXT;
ALTER TABLE "stock_count_sessions" ADD COLUMN IF NOT EXISTS "postedBy" TEXT;

ALTER TABLE "stock_count_lines" ALTER COLUMN "variance" TYPE DOUBLE PRECISION;
ALTER TABLE "stock_count_lines" ADD COLUMN IF NOT EXISTS "counted" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "stock_count_lines" ADD COLUMN IF NOT EXISTS "unitCost" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "stock_count_lines" ADD COLUMN IF NOT EXISTS "note" TEXT;
