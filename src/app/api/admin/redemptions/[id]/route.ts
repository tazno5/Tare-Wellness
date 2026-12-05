import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyAdminToken } from "@/lib/admin-auth";

// PATCH /api/admin/redemptions/[id] — Update the scheduling workflow for a
// single redemption.
//
// Body (any subset of):
//   {
//     schedulingStatus?: "pending" | "contacted" | "scheduled" | "completed",
//     adminNotes?:        string | null,
//     scheduledFor?:      ISO8601 string | null
//   }
//
// Side effects:
//   - When schedulingStatus moves TO "contacted" and `contactedAt` is null,
//     we auto-stamp `contactedAt = now()`. This means the admin just has to
//     click the WhatsApp button + change the status to "contacted"; we
//     record when they did it for the audit trail.
//   - When schedulingStatus moves to "completed", we do NOT touch the
//     gift card `status` field — the gift card lifecycle (active/redeemed/
//     expired/cancelled) is independent. The admin can still mark a
//     redemption as scheduling-completed even if sessionsRemaining > 0
//     (e.g. multi-session cards where the customer scheduled only their
//     first session and will reach out again later for the next one).
//
// Auth: ADMIN_SECRET Bearer token, same as every admin route.

const VALID_STATUSES = ["pending", "contacted", "scheduled", "completed"] as const;

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!process.env.ADMIN_SECRET) {
      return NextResponse.json(
        { error: "Admin not configured. Set ADMIN_SECRET env var." },
        { status: 503 },
      );
    }

    if (!verifyAdminToken(req.headers.get("authorization"))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const { schedulingStatus, adminNotes, scheduledFor } = body as {
      schedulingStatus?: string;
      adminNotes?: string | null;
      scheduledFor?: string | null;
    };

    // Validate schedulingStatus if present.
    if (
      schedulingStatus !== undefined &&
      schedulingStatus !== null &&
      !(VALID_STATUSES as readonly string[]).includes(schedulingStatus)
    ) {
      return NextResponse.json(
        { error: `Invalid schedulingStatus. Must be one of: ${VALID_STATUSES.join(", ")}` },
        { status: 400 },
      );
    }

    // Look up the redemption so we know whether to stamp contactedAt.
    const existing = await db.redemption.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Redemption not found" }, { status: 404 });
    }

    // Build the update payload — only include fields that were sent.
    const update: Record<string, unknown> = {};
    if (schedulingStatus !== undefined) {
      update.schedulingStatus = schedulingStatus;
      // Auto-stamp contactedAt on the pending → contacted transition.
      // If the admin re-sets to "contacted" (already contacted), don't
      // overwrite the original timestamp — preserve the first contact time.
      if (schedulingStatus === "contacted" && !existing.contactedAt) {
        update.contactedAt = new Date();
      }
    }
    if (adminNotes !== undefined) {
      // Allow null to clear notes; otherwise trim to a reasonable max.
      update.adminNotes = adminNotes === null ? null : String(adminNotes).slice(0, 2000);
    }
    if (scheduledFor !== undefined) {
      update.scheduledFor = scheduledFor === null ? null : new Date(scheduledFor);
    }

    const updated = await db.redemption.update({
      where: { id },
      data: update,
      include: {
        user: { select: { id: true, name: true, email: true } },
        order: { select: { id: true, orderNumber: true, buyerName: true, buyerEmail: true } },
        orderItem: { select: { id: true, cardTitle: true, cardSessions: true, recipientName: true, recipientEmail: true } },
      },
    });

    return NextResponse.json({ success: true, redemption: updated });
  } catch (error) {
    console.error("Admin redemptions PATCH error:", error);
    return NextResponse.json(
      { error: "Failed to update redemption", details: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
