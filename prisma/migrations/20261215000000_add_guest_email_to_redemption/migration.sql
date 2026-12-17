-- AddColumn: guest email on Redemption
--
-- When a guest (not logged in) redeems a gift card and submits the WhatsApp
-- scheduling form on /redeem, we capture their email alongside their phone
-- number. This lets the admin reach them via email if WhatsApp fails, and
-- gives us a contact address for the redeemer that's distinct from the
-- purchaser's email (Order.buyerEmail) and the recipient's email
-- (OrderItem.recipientEmail) — those are set at order time and don't
-- necessarily belong to the person who actually redeemed the code.
--
-- Nullable so existing rows backfill cleanly.

ALTER TABLE "Redemption" ADD COLUMN "guestEmail" TEXT;
