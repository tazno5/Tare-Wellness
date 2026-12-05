-- AddColumn: admin scheduling workflow on Redemption
--
-- Tracks the fulfillment lifecycle AFTER a redeemer submits their WhatsApp
-- number on /redeem. This is distinct from the existing `status` column
-- (which tracks the gift card lifecycle: active/redeemed/expired/cancelled).
--
--   schedulingStatus  — pending | contacted | scheduled | completed
--   adminNotes        — free-text notes the admin can jot on each redemption
--   contactedAt       — timestamp the admin first messaged the redeemer
--   scheduledFor      — when the session has been agreed for (optional)
--
-- All four columns are nullable-or-defaulted so existing rows backfill cleanly.

ALTER TABLE "Redemption" ADD COLUMN "schedulingStatus" TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE "Redemption" ADD COLUMN "adminNotes" TEXT;
ALTER TABLE "Redemption" ADD COLUMN "contactedAt" TIMESTAMP(3);
ALTER TABLE "Redemption" ADD COLUMN "scheduledFor" TIMESTAMP(3);

-- Index the scheduling status so the admin can quickly filter to
-- "pending" redemptions (the queue) without a full table scan.
CREATE INDEX "Redemption_schedulingStatus_idx" ON "Redemption"("schedulingStatus");
