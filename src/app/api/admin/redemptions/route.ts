import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyAdminToken } from "@/lib/admin-auth";

// GET /api/admin/redemptions — List redemptions for the admin dashboard.
//
// Returns redemptions that have entered the WhatsApp scheduling workflow
// (i.e. the redeemer has submitted a phone number via /redeem), ordered
// newest-first by redeemedAt.
//
// Supports two query params for filtering:
//   ?status=pending|contacted|scheduled|completed  — filter by schedulingStatus
//   ?q=<search>                                     — fuzzy search code/email/name/phone
//
// Each row includes:
//   - the redemption itself (code, phoneNumber, schedulingStatus, etc.)
//   - the user that redeemed it (may be null — guest checkout case)
//   - the parent order's buyerEmail/buyerName (the purchaser, not the redeemer)
//   - the order item snapshot (cardTitle, cardSessions) for display
//
// Auth: ADMIN_SECRET Bearer token, same as every admin route.

const VALID_STATUSES = ["pending", "contacted", "scheduled", "completed"] as const;

export async function GET(req: Request) {
  try {
    if (!process.env.ADMIN_SECRET) {
      return NextResponse.json({ error: "Admin not configured" }, { status: 503 });
    }
    if (!verifyAdminToken(req.headers.get("authorization"))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(req.url);
    const statusParam = url.searchParams.get("status");
    const q = url.searchParams.get("q")?.trim();

    // Build the where clause. We only surface redemptions that have a
    // phone number — those are the ones that have entered the scheduling
    // workflow. Redemptions without a phone number are still "active"
    // codes that haven't been redeemed via /redeem yet.
    const where: Record<string, unknown> = {
      phoneNumber: { not: null },
    };

    if (statusParam && (VALID_STATUSES as readonly string[]).includes(statusParam)) {
      where.schedulingStatus = statusParam;
    }

    if (q) {
      // Fuzzy search across code, phone, redeemer email/name, and buyer email/name.
      // Case-insensitive contains.
      where.OR = [
        { code: { contains: q, mode: "insensitive" } },
        { phoneNumber: { contains: q, mode: "insensitive" } },
        { user: { email: { contains: q, mode: "insensitive" } } },
        { user: { name: { contains: q, mode: "insensitive" } } },
        { order: { buyerEmail: { contains: q, mode: "insensitive" } } },
        { order: { buyerName: { contains: q, mode: "insensitive" } } },
      ];
    }

    const redemptions = await db.redemption.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true } },
        order: { select: { id: true, orderNumber: true, buyerName: true, buyerEmail: true } },
        orderItem: { select: { id: true, cardTitle: true, cardSessions: true, recipientName: true, recipientEmail: true } },
      },
      orderBy: { redeemedAt: "desc" },
      take: 200,
    });

    return NextResponse.json({ redemptions });
  } catch (error) {
    console.error("Admin redemptions GET error:", error);
    return NextResponse.json(
      { error: "Failed to fetch redemptions", details: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
