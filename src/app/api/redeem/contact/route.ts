import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";

// POST /api/redeem/contact — Save the redeemer's WhatsApp number and
// send an admin notification email with all the redemption details.
// Called from the modal on /redeem after successful redemption.

const contactSchema = z.object({
  code: z.string().min(1),
  phoneNumber: z.string().min(5).max(30),
  // Email is required for guest redeemers so the admin has a fallback contact
  // channel if WhatsApp fails. For logged-in redeemers, the email is read
  // from their session (redemption.user.email) and this field is ignored.
  email: z.string().email().max(254).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = contactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input. Please provide your code and WhatsApp number." },
        { status: 400 },
      );
    }

    const { code, phoneNumber, email } = parsed.data;

    // Find the redemption by code
    const normalizedCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const dashedCode = normalizedCode.replace(/(.{4})(?=.)/g, "$1-");

    const redemption = await db.redemption.findFirst({
      where: {
        OR: [{ code: dashedCode }, { code: normalizedCode }],
      },
      include: {
        orderItem: true,
        user: true,
      },
    });

    if (!redemption) {
      return NextResponse.json(
        { error: "Redemption not found" },
        { status: 404 },
      );
    }

    // Save the phone number + guest email to the redemption record.
    // guestEmail is only stored when the redeemer is a guest (no user account);
    // for logged-in redeemers, we already have their email via redemption.user.email
    // and storing it here would be redundant.
    const updateData: { phoneNumber: string; guestEmail?: string | null } = { phoneNumber };
    if (!redemption.userId && email) {
      updateData.guestEmail = email.trim().toLowerCase();
    }
    await db.redemption.update({
      where: { id: redemption.id },
      data: updateData,
    });

    // Send admin notification email with all the details
    const adminEmail = process.env.ADMIN_EMAIL || process.env.EMAIL_FROM || "hello@tarewellness.com";
    const adminAddr = adminEmail.match(/<([^>]+)>/)?.[1] || adminEmail;

    const cardTitle = redemption.orderItem?.cardTitle || "Gift Card";
    const sessionsRemaining = redemption.sessionsRemaining;
    // Prefer the logged-in user's email; fall back to the guest email they
    // just submitted. "Unknown" only happens if both are missing, which
    // shouldn't occur since the contact form requires an email for guests.
    const redeemerEmail = redemption.user?.email || email || "Unknown";
    const redeemerName = redemption.user?.name || redemption.orderItem?.recipientName || "Guest";

    // Send admin notification via Brevo (direct call, same as other email helpers)
    const { sendAdminNotificationEmail } = await import("@/lib/email-helpers");
    
    await sendAdminNotificationEmail({
      orderNumber: redemption.code,
      buyerName: `${redeemerName} (REDEMPTION)`,
      buyerEmail: redeemerEmail,
      totalAmount: redemption.creditAmount,
      paymentMethod: "WhatsApp scheduling",
      recipientCount: sessionsRemaining,
      recipientNames: [cardTitle],
      // Land the admin directly on the redemptions queue — they need to
      // act on this notification, not just see it.
      dashboardPath: "/admin?tab=redemptions",
    }).catch((err) => {
      console.error("[redeem/contact] Failed to send admin notification:", err);
    });

    // Also send a simple notification email with the WhatsApp number
    const brevoApiKey = process.env.BREVO_API_KEY;
    if (brevoApiKey) {
      try {
        const BrevoClient = (await import("@getbrevo/brevo")).BrevoClient;
        const brevo = new BrevoClient({ apiKey: brevoApiKey });
        const senderRaw = process.env.EMAIL_FROM || "Tare Wellness <hello@tarewellness.com>";
        const sender = {
          name: senderRaw.match(/^(.*?)\s*</)?.[1]?.trim() || "Tare Wellness",
          email: senderRaw.match(/<([^>]+)>/)?.[1] || "hello@tarewellness.com",
        };

        const subject = `New Redemption — ${redemption.code} — WhatsApp: ${phoneNumber}`;
        const siteUrl = (process.env.NEXTAUTH_URL || "https://www.tarewellness.com").replace(/\/$/, "");
        const dashboardUrl = `${siteUrl}/admin?tab=redemptions`;
        const html = `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; background: #FFF5EE; padding: 20px;">
            <div style="background: white; border-radius: 24px; padding: 32px;">
              <p style="font-size: 13px; font-weight: bold; letter-spacing: 3px; text-transform: uppercase; color: #F10897; margin: 0 0 16px 0;">TARE · NEW REDEMPTION</p>
              <h1 style="font-family: Georgia, serif; color: #4E0030; font-size: 24px; margin: 0 0 20px 0;">Someone just redeemed a gift card!</h1>
              <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #4E0030;">
                <tr><td style="padding: 8px 0; font-weight: bold; width: 40%;">Redemption Code:</td><td style="padding: 8px 0; font-family: monospace;">${redemption.code}</td></tr>
                <tr><td style="padding: 8px 0; font-weight: bold;">Gift Card Type:</td><td style="padding: 8px 0;">${cardTitle}</td></tr>
                <tr><td style="padding: 8px 0; font-weight: bold;">Redeemer Name:</td><td style="padding: 8px 0;">${redeemerName}</td></tr>
                <tr><td style="padding: 8px 0; font-weight: bold;">Redeemer Email:</td><td style="padding: 8px 0;">${redeemerEmail}</td></tr>
                <tr><td style="padding: 8px 0; font-weight: bold;">WhatsApp Number:</td><td style="padding: 8px 0; font-size: 18px; font-weight: bold; color: #F10897;">${phoneNumber}</td></tr>
                <tr><td style="padding: 8px 0; font-weight: bold;">Sessions Remaining:</td><td style="padding: 8px 0;">${sessionsRemaining}</td></tr>
              </table>
              <a href="${dashboardUrl}" style="display: inline-block; background: #F10897; color: white; padding: 12px 24px; border-radius: 50px; text-decoration: none; font-weight: 600; font-size: 14px; margin-top: 24px;">Open Redemptions Queue</a>
              <p style="color: #4E0030; opacity: 0.7; font-size: 13px; margin-top: 24px;">Click the button above to open the redemption in the admin dashboard, where you can message the customer on WhatsApp with one click and track the scheduling workflow.</p>
            </div>
          </div>`;

        await brevo.transactionalEmails.sendTransacEmail({
          sender,
          to: [{ email: adminAddr }],
          subject,
          htmlContent: html,
          tags: ["redemption", "scheduling"],
        });
      } catch (err) {
        console.error("[redeem/contact] Brevo send error:", err);
      }
    }

    return NextResponse.json({
      success: true,
      message: "We'll be in touch within 24 hours!",
    });
  } catch (error) {
    console.error("Redeem contact error:", error);
    return NextResponse.json(
      { error: "Failed to submit. Please try again." },
      { status: 500 },
    );
  }
}
