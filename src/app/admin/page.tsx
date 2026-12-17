"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  Package,
  Users,
  Calendar,
  TrendingUp,
  Lock,
  Loader2,
  ArrowRight,
  CheckCircle2,
  Clock,
  Mail,
  AlertCircle,
  LogOut,
  Gift,
  Ticket,
  Settings as SettingsIcon,
  Building2,
  Save,
  Trash2,
  MessageCircle,
  Phone,
  StickyNote,
  CalendarClock,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { CopyCodeButton } from "@/components/ui/copy-code-button";

type Stats = {
  totalOrders: number;
  totalUsers: number;
  totalBookings: number;
  totalRevenue: number;
  pendingOrders: number;
  activeRedemptions: number;
  emailsNotSent: number;
};

type AdminOrder = {
  id: string;
  orderNumber: string;
  status: string;
  totalAmount: number;
  buyerName: string;
  buyerEmail: string;
  paymentMethod: string;
  createdAt: string;
  orderItems: {
    id: string;
    cardTitle: string;
    cardPrice: number;
    recipientName: string;
    recipientEmail: string;
    emailSent: boolean;
    redemption: {
      code: string;
      status: string;
      sessionsRemaining: number;
      sessionsUsed: number;
    } | null;
  }[];
};

type AdminBooking = {
  id: string;
  bookingNumber: string;
  sessionTitle: string;
  sessionPrice: number;
  therapistName: string;
  scheduledDate: string;
  scheduledTime: string;
  status: string;
  user: { name: string; email: string };
  redemption: { orderItem: { cardTitle: string } } | null;
};

type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
  _count: { orders: number; bookings: number; redemptions: number };
};

type AdminRedemption = {
  id: string;
  code: string;
  creditAmount: number;
  sessionsRemaining: number;
  sessionsUsed: number;
  status: string;
  phoneNumber: string | null;
  guestEmail: string | null; // email captured from guest redeemers on /redeem
  schedulingStatus: string; // "pending" | "contacted" | "scheduled" | "completed"
  adminNotes: string | null;
  contactedAt: string | null;
  scheduledFor: string | null;
  redeemedAt: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string } | null;
  order: { id: string; orderNumber: string; buyerName: string; buyerEmail: string } | null;
  orderItem: { id: string; cardTitle: string; cardSessions: number; recipientName: string; recipientEmail: string } | null;
};

type SchedulingStatus = "pending" | "contacted" | "scheduled" | "completed";
const SCHEDULING_STATUSES: SchedulingStatus[] = ["pending", "contacted", "scheduled", "completed"];

const SCHEDULING_STATUS_META: Record<
  SchedulingStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  pending: {
    label: "Pending",
    badgeClass: "bg-[#FFE0C2] text-[#cc6600]",
    dotClass: "bg-[#cc6600]",
  },
  contacted: {
    label: "Contacted",
    badgeClass: "bg-[#BCE1F0]/40 text-[#1a4a6e]",
    dotClass: "bg-[#1a4a6e]",
  },
  scheduled: {
    label: "Scheduled",
    badgeClass: "bg-[#C7B2E2]/40 text-[#4E0030]",
    dotClass: "bg-[#7a1f5a]",
  },
  completed: {
    label: "Completed",
    badgeClass: "bg-[#B5E1C3]/40 text-[#2d6e4f]",
    dotClass: "bg-[#2d6e4f]",
  },
};

type Tab = "overview" | "orders" | "redemptions" | "bookings" | "users" | "settings";

export default function AdminPage() {
  const { toast } = useToast();
  const [authed, setAuthed] = useState(false);
  const [secret, setSecret] = useState("");
  const [checking, setChecking] = useState(false);

  const [stats, setStats] = useState<Stats | null>(null);
  const [orders, setOrders] = useState<AdminOrder[] | null>(null);
  const [redemptions, setRedemptions] = useState<AdminRedemption[] | null>(null);
  const [redemptionsPendingCount, setRedemptionsPendingCount] = useState<number | null>(null);
  const [redemptionFilter, setRedemptionFilter] = useState<SchedulingStatus | "all">("pending");
  const [redemptionSearch, setRedemptionSearch] = useState("");
  const [updatingRedemptionId, setUpdatingRedemptionId] = useState<string | null>(null);
  const [bookings, setBookings] = useState<AdminBooking[] | null>(null);
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(false);
  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);
  const [bankDetails, setBankDetails] = useState({ bankName: "", accountName: "", accountNumber: "", whatsappNumber: "", therapistName: "", whatsappLink: "", instagramLink: "", threadsLink: "", twitterLink: "" });
  const [savingBank, setSavingBank] = useState(false);
  const [bankLoaded, setBankLoaded] = useState(false);

  // Danger Zone — Clear All Data state
  const [clearDataConfirm, setClearDataConfirm] = useState(false);
  const [clearDataText, setClearDataText] = useState("");
  const [clearingData, setClearingData] = useState(false);
  const [clearDataResult, setClearDataResult] = useState<{ message: string; deleted: { bookings: number; redemptions: number; orderItems: number; orders: number; users: number } } | null>(null);
  const [regeneratingCode, setRegeneratingCode] = useState(false);

  const handleOpenDangerZone = () => {
    setClearDataConfirm(true);
    setClearDataText("");
    setClearDataResult(null);
  };

  // "Forgot Code?" — generates a new confirmation phrase and emails it
  // to the admin address. The phrase is NOT shown in the UI — it's
  // only sent via email so nobody watching the screen can see it.
  const handleForgotCode = async () => {
    setRegeneratingCode(true);
    try {
      const res = await fetch("/api/admin/clear-data", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${secret}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate new code");
      toast({
        title: "New code sent",
        description: "A new confirmation code has been emailed to the admin address. Check your inbox.",
      });
    } catch (error) {
      toast({
        title: "Failed to send new code",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setRegeneratingCode(false);
    }
  };

  const handleClearData = async () => {
    setClearingData(true);
    try {
      const res = await fetch("/api/admin/clear-data", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${secret}`,
        },
        body: JSON.stringify({ confirm: clearDataText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to clear data");
      setClearDataResult(data);
      toast({ title: "Data cleared", description: "All test data has been permanently deleted." });
      setStats(null);
      setOrders(null);
      setBookings(null);
      setUsers(null);
    } catch (error) {
      toast({ title: "Failed to clear data", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
    } finally {
      setClearingData(false);
    }
  };
  const [schedule, setSchedule] = useState<Record<string, string[]>>({
    monday: [], tuesday: [], wednesday: [], thursday: [], friday: [], saturday: [], sunday: [],
  });
  const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

  useEffect(() => {
    const stored = localStorage.getItem("tare-admin-secret");
    if (stored) {
      setSecret(stored);
      setAuthed(true);
    }
  }, []);

  // Read ?tab=redemptions from the URL so email links land directly on
  // the redemptions queue (the admin notification email now contains
  // /admin?tab=redemptions). Also supports ?tab=orders / ?tab=bookings /
  // ?tab=users / ?tab=settings / ?tab=overview.
  const searchParams = useSearchParams();
  useEffect(() => {
    if (!authed) return;
    const tabParam = searchParams.get("tab");
    const validTabs: Tab[] = ["overview", "orders", "redemptions", "bookings", "users", "settings"];
    if (tabParam && (validTabs as readonly string[]).includes(tabParam)) {
      setActiveTab(tabParam as Tab);
    }
  }, [authed, searchParams]);

  const apiCall = useCallback(async (endpoint: string) => {
    const token = localStorage.getItem("tare-admin-secret");
    const res = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      localStorage.removeItem("tare-admin-secret");
      setAuthed(false);
      throw new Error("Unauthorized");
    }
    if (!res.ok) throw new Error("Failed");
    return res.json();
  }, []);

  // Confirm receipt of a bank transfer — marks the order as "completed"
  // and triggers gift card emails to all recipients.
  const confirmOrder = async (orderId: string) => {
    setConfirmingOrderId(orderId);
    try {
      const token = localStorage.getItem("tare-admin-secret");
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: "completed" }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || "Failed to confirm order");
      }
      const data = await res.json();
      toast({
        title: "Transfer confirmed!",
        description: "Gift card emails sent to all recipients.",
      });
      // Update the order in the local state (don't refetch everything)
      if (orders) {
        setOrders(
          orders.map((o) =>
            o.id === orderId
              ? { ...o, status: "completed", orderItems: o.orderItems.map((item) => ({ ...item, confirmed: true, emailSent: true })) }
              : o
          )
        );
      }
      // Also refresh stats since pending count changed
      apiCall("/api/admin/stats").then(setStats).catch(() => {});
    } catch (error) {
      toast({
        title: "Confirmation failed",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setConfirmingOrderId(null);
    }
  };

  useEffect(() => {
    if (!authed) return;
    setLoading(true);
    apiCall("/api/admin/stats")
      .then(setStats)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [authed, apiCall]);

  useEffect(() => {
    if (!authed || activeTab !== "orders") return;
    if (orders) return;
    apiCall("/api/admin/orders").then(setOrders).catch(() => {});
  }, [authed, activeTab, orders, apiCall]);

  // Fetch the redemptions queue when the Redemptions tab is opened.
  // Refetches when the filter changes so the admin sees fresh data.
  useEffect(() => {
    if (!authed || activeTab !== "redemptions") return;
    const params = new URLSearchParams();
    if (redemptionFilter !== "all") params.set("status", redemptionFilter);
    const q = redemptionSearch.trim();
    if (q) params.set("q", q);
    const qs = params.toString() ? `?${params.toString()}` : "";
    apiCall(`/api/admin/redemptions${qs}`)
      .then((data: { redemptions: AdminRedemption[] }) => setRedemptions(data.redemptions))
      .catch(() => setRedemptions(null));
  }, [authed, activeTab, redemptionFilter, redemptionSearch, apiCall]);

  // Fetch the pending count separately so the badge in the tab bar is
  // always accurate even before the admin opens the tab. Runs on auth
  // and re-runs whenever stats refresh (which already happens after
  // order confirmations, clear-data, etc.).
  useEffect(() => {
    if (!authed) return;
    apiCall("/api/admin/redemptions?status=pending")
      .then((data: { redemptions: AdminRedemption[] }) =>
        setRedemptionsPendingCount(data.redemptions.length))
      .catch(() => setRedemptionsPendingCount(null));
  }, [authed, apiCall]);

  // PATCH a redemption's schedulingStatus / adminNotes / scheduledFor.
  // Used by the inline status dropdown and the notes field on each row.
  const updateRedemption = async (
    id: string,
    patch: { schedulingStatus?: SchedulingStatus; adminNotes?: string | null; scheduledFor?: string | null },
  ) => {
    setUpdatingRedemptionId(id);
    try {
      const token = localStorage.getItem("tare-admin-secret");
      const res = await fetch(`/api/admin/redemptions/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || "Failed to update");
      }
      const data = await res.json();
      const updated: AdminRedemption = data.redemption;
      // Optimistically update local state instead of refetching everything.
      setRedemptions((prev) =>
        prev ? prev.map((r) => (r.id === id ? { ...r, ...updated } : r)) : prev,
      );
      // If status changed, the pending badge count may need updating.
      if (patch.schedulingStatus) {
        apiCall("/api/admin/redemptions?status=pending")
          .then((d: { redemptions: AdminRedemption[] }) => setRedemptionsPendingCount(d.redemptions.length))
          .catch(() => {});
      }
    } catch (error) {
      toast({
        title: "Update failed",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setUpdatingRedemptionId(null);
    }
  };

  // Build the wa.me deep link for the admin's "Message on WhatsApp" button.
  // Strips everything except digits from the stored phone number (which the
  // redeemer entered with a + and possibly spaces/dashes), then composes a
  // pre-filled intro message so the admin just has to hit send.
  const buildWhatsAppLink = (r: AdminRedemption): string => {
    const raw = (r.phoneNumber || "").replace(/[^0-9]/g, "");
    // Fallback to no number if empty — opens WhatsApp with just the pre-filled message
    const redeemerName = r.user?.name || r.orderItem?.recipientName || "there";
    const cardTitle = r.orderItem?.cardTitle || "your gift card";
    const sessions = r.sessionsRemaining;
    const intro = `Hi ${redeemerName}, this is Tare from Tare Wellness. I received your gift card redemption (${r.code} — ${cardTitle}, ${sessions} session${sessions === 1 ? "" : "s"} remaining). When would be a good time to schedule your wellness session?`;
    const text = encodeURIComponent(intro);
    return raw ? `https://wa.me/${raw}?text=${text}` : `https://wa.me/?text=${text}`;
  };

  useEffect(() => {
    if (!authed || activeTab !== "bookings") return;
    if (bookings) return;
    apiCall("/api/admin/bookings").then(setBookings).catch(() => {});
  }, [authed, activeTab, bookings, apiCall]);

  useEffect(() => {
    if (!authed || activeTab !== "users") return;
    if (users) return;
    apiCall("/api/admin/users").then(setUsers).catch(() => {});
  }, [authed, activeTab, users, apiCall]);

  // Fetch bank details when settings tab is opened
  useEffect(() => {
    if (!authed || activeTab !== "settings") return;
    if (bankLoaded) return;
    apiCall("/api/admin/settings").then((data) => {
      setBankDetails({
        bankName: data.bankName || "",
        accountName: data.accountName || "",
        accountNumber: data.accountNumber || "",
        whatsappNumber: data.whatsappNumber || "", whatsappLink: data.whatsappLink || "", instagramLink: data.instagramLink || "", threadsLink: data.threadsLink || "", twitterLink: data.twitterLink || "",
        therapistName: data.therapistName || "",
      });
      // Load counselor schedule if it exists
      if (data.counselorSchedule) {
        try {
          const parsed = typeof data.counselorSchedule === "string"
            ? JSON.parse(data.counselorSchedule)
            : data.counselorSchedule;
          setSchedule({
            monday: parsed.monday || [],
            tuesday: parsed.tuesday || [],
            wednesday: parsed.wednesday || [],
            thursday: parsed.thursday || [],
            friday: parsed.friday || [],
            saturday: parsed.saturday || [],
            sunday: parsed.sunday || [],
          });
        } catch { /* keep default */ }
      }
      setBankLoaded(true);
    }).catch(() => {});
  }, [authed, activeTab, bankLoaded, apiCall]);

  // Save bank details
  const saveBankDetails = async () => {
    setSavingBank(true);
    try {
      const token = localStorage.getItem("tare-admin-secret");
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...bankDetails,
          counselorSchedule: JSON.stringify(schedule),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || "Failed to save");
      }
      toast({
        title: "Settings saved!",
        description: "Bank details, WhatsApp number, and therapist name will appear on the relevant pages.",
      });
    } catch (error) {
      toast({
        title: "Save failed",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSavingBank(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecking(true);
    try {
      const res = await fetch("/api/admin/stats", {
        headers: { Authorization: `Bearer ${secret}` },
      });
      if (res.status === 401) {
        toast({ title: "Invalid secret", description: "Check the ADMIN_SECRET env var.", variant: "destructive" });
        return;
      }
      if (!res.ok) {
        toast({ title: "Admin not configured", description: "Set ADMIN_SECRET in Vercel env vars.", variant: "destructive" });
        return;
      }
      localStorage.setItem("tare-admin-secret", secret);
      setAuthed(true);
      const data = await res.json();
      setStats(data);
      toast({ title: "Admin access granted" });
    } catch {
      toast({ title: "Connection failed", variant: "destructive" });
    } finally {
      setChecking(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("tare-admin-secret");
    setAuthed(false);
    setStats(null);
    setOrders(null);
    setRedemptions(null);
    setRedemptionsPendingCount(null);
    setBookings(null);
    setUsers(null);
  };

  const formatPrice = (n: number) => `₦${n.toLocaleString()}`;
  // Date-only formatter — for scheduled session dates. The time is shown
  // separately via the scheduledTime field (e.g. "10:00 AM") in the Bookings
  // tab, so we don't include it here to avoid confusion.
  const formatDate = (iso: string) => new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });

  // Date+time formatter — for transaction timestamps (order createdAt, user
  // signup createdAt). The admin needs to know WHEN a transaction happened,
  // not just which day — two orders on the same day at 09:00 vs 23:00 are
  // very different events. Format: "19 Sept 2026, 14:30" (24-hour clock).
  // Uses the Africa/Lagos timezone (the project's target market) so the
  // timestamp matches what the admin sees on their local clock.
  const formatDateTime = (iso: string) =>
    new Date(iso).toLocaleString("en-NG", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Africa/Lagos",
    });

  if (!authed) {
    return (
      <main className="relative flex flex-1 flex-col items-center justify-center overflow-x-hidden px-5 py-20">
        <div className="w-full max-w-md">
          <div className="rounded-3xl bg-white p-8 shadow-[0_15px_50px_rgba(78,0,48,0.15)]">
            <div className="text-center">
              <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#4E0030]">
                <Lock className="h-6 w-6 text-white" strokeWidth={2.5} />
              </div>
              <h1 className="mt-4 font-fraunces text-2xl font-bold text-[#4E0030]">Admin Dashboard</h1>
              <p className="mt-1 font-sans text-sm text-[#4E0030]/60">Enter your admin secret to continue</p>
            </div>
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <input
                type="password"
                required
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder="Admin secret"
                className="h-12 w-full rounded-2xl border border-maroon/15 bg-white px-4 font-mono text-sm text-maroon placeholder:text-maroon/30 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30"
              />
              <button
                type="submit"
                disabled={checking}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#4E0030] px-7 py-3.5 font-sans text-sm font-semibold text-white transition-all hover:bg-[#3a0024] active:scale-95 disabled:opacity-50"
              >
                {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                {checking ? "Checking..." : "Unlock Dashboard"}
              </button>
            </form>
            <Link href="/" className="mt-4 block text-center font-sans text-xs text-[#4E0030]/50 hover:text-[#F10897]">← Back to site</Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="relative flex flex-1 flex-col overflow-x-hidden px-5 py-8 sm:px-8 lg:px-12">
      {/* Header */}
      <div className="mx-auto w-full max-w-6xl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-fraunces text-2xl font-bold text-[#4E0030] sm:text-3xl">Admin Dashboard</h1>
            <p className="mt-1 font-sans text-xs text-[#4E0030]/60">Tare Wellness — Management Console</p>
          </div>
          <div className="flex gap-2">
            <Link href="/" className="inline-flex items-center gap-1.5 rounded-full bg-white border border-maroon/15 px-4 py-2 font-sans text-xs font-semibold text-[#4E0030] hover:bg-blush/20">
              View Site
            </Link>
            <button onClick={handleLogout} className="inline-flex items-center gap-1.5 rounded-full bg-white border border-maroon/15 px-4 py-2 font-sans text-xs font-semibold text-[#F10897] hover:bg-[#E8B6D5]/15">
              <LogOut className="h-3.5 w-3.5" /> Exit
            </button>
          </div>
        </div>

        {/* Stats cards */}
        {loading && !stats ? (
          <div className="mt-8 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-[#F10897]" /></div>
        ) : stats ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard icon={<TrendingUp className="h-4 w-4" />} label="Revenue" value={formatPrice(stats.totalRevenue)} color="bg-[#B5E1C3]/30" textColor="text-[#2d6e4f]" />
            <StatCard icon={<Package className="h-4 w-4" />} label="Orders" value={String(stats.totalOrders)} color="bg-[#C7B2E2]/30" textColor="text-[#4E0030]" />
            <StatCard icon={<Users className="h-4 w-4" />} label="Users" value={String(stats.totalUsers)} color="bg-[#BCE1F0]/30" textColor="text-[#1a4a6e]" />
            <StatCard icon={<Calendar className="h-4 w-4" />} label="Bookings" value={String(stats.totalBookings)} color="bg-[#E8B6D5]/30" textColor="text-[#7a1f5a]" />
          </div>
        ) : null}

        {/* Alert banners */}
        {stats && stats.pendingOrders > 0 && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#FFE0C2] p-3">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#cc6600]" />
            <p className="font-sans text-xs text-[#cc6600]">{stats.pendingOrders} pending order(s) awaiting bank transfer confirmation</p>
          </div>
        )}
        {stats && stats.emailsNotSent > 0 && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#FFD6D6] p-3">
            <Mail className="h-4 w-4 shrink-0 text-red-600" />
            <p className="font-sans text-xs text-red-600">{stats.emailsNotSent} gift card email(s) failed to send — recipients can still redeem via code</p>
          </div>
        )}

        {/* Tabs */}
        <div className="mt-6 flex gap-2 overflow-x-auto rounded-2xl bg-white/60 p-1.5">
          {([
            { id: "overview", label: "Overview", icon: <TrendingUp className="h-4 w-4" /> },
            { id: "orders", label: "Orders", icon: <Package className="h-4 w-4" /> },
            { id: "redemptions", label: "Redemptions", icon: <Gift className="h-4 w-4" />, badge: redemptionsPendingCount },
            { id: "bookings", label: "Bookings", icon: <Calendar className="h-4 w-4" /> },
            { id: "users", label: "Users", icon: <Users className="h-4 w-4" /> },
            { id: "settings", label: "Settings", icon: <SettingsIcon className="h-4 w-4" /> },
          ] as { id: Tab; label: string; icon: React.ReactNode; badge?: number | null }[]).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`relative inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-3 font-sans text-sm font-semibold transition-all ${
                activeTab === tab.id ? "bg-[#4E0030] text-white shadow-sm" : "text-[#4E0030]/70 hover:bg-white"
              }`}
            >
              {tab.icon}
              {tab.label}
              {typeof tab.badge === "number" && tab.badge > 0 && (
                <span
                  className={`ml-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 font-sans text-[10px] font-bold ${
                    activeTab === tab.id ? "bg-white text-[#F10897]" : "bg-[#F10897] text-white"
                  }`}
                  aria-label={`${tab.badge} pending redemptions awaiting contact`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div className="mt-6 pb-12">
          {activeTab === "overview" && stats && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <InfoCard icon={<Gift className="h-5 w-5" />} title="Active Gift Card Codes" value={String(stats.activeRedemptions)} subtitle="Codes not yet redeemed" />
                <InfoCard icon={<Ticket className="h-5 w-5" />} title="Pending Orders" value={String(stats.pendingOrders)} subtitle="Awaiting bank transfer" />
                {typeof redemptionsPendingCount === "number" && redemptionsPendingCount > 0 && (
                  <button onClick={() => setActiveTab("redemptions")} className="text-left">
                    <InfoCard
                      icon={<MessageCircle className="h-5 w-5" />}
                      title="Redemptions Awaiting Contact"
                      value={String(redemptionsPendingCount)}
                      subtitle="Click to open the queue"
                    />
                  </button>
                )}
              </div>
              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <h3 className="font-fraunces text-lg font-bold text-[#4E0030]">Quick Actions</h3>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button onClick={() => setActiveTab("orders")} className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF5EE] px-4 py-2 font-sans text-xs font-semibold text-[#4E0030] hover:bg-blush/20">
                    <Package className="h-3.5 w-3.5" /> View All Orders
                  </button>
                  <button onClick={() => setActiveTab("redemptions")} className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF5EE] px-4 py-2 font-sans text-xs font-semibold text-[#4E0030] hover:bg-blush/20">
                    <Gift className="h-3.5 w-3.5" /> View Redemptions Queue
                  </button>
                  <button onClick={() => setActiveTab("bookings")} className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF5EE] px-4 py-2 font-sans text-xs font-semibold text-[#4E0030] hover:bg-blush/20">
                    <Calendar className="h-3.5 w-3.5" /> View All Bookings
                  </button>
                  <button onClick={() => setActiveTab("users")} className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF5EE] px-4 py-2 font-sans text-xs font-semibold text-[#4E0030] hover:bg-blush/20">
                    <Users className="h-3.5 w-3.5" /> View All Users
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === "orders" && (
            <div className="space-y-3">
              {!orders ? (
                <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-[#F10897]" /></div>
              ) : orders.length === 0 ? (
                <EmptyState label="No orders yet" />
              ) : (
                orders.map((order) => (
                  <div key={order.id} className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-maroon/10 pb-3">
                      <div>
                        <p className="font-sans text-sm font-bold text-[#4E0030]">{order.orderNumber}</p>
                        <p className="font-sans text-xs text-[#4E0030]/60">{formatDateTime(order.createdAt)} · {order.buyerName} · {order.buyerEmail}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-sans text-sm font-bold text-[#F10897]">{formatPrice(order.totalAmount)}</p>
                        <span className={`inline-block rounded-full px-2 py-0.5 font-sans text-[10px] font-bold uppercase ${
                          order.status === "completed" ? "bg-[#B5E1C3]/30 text-[#2d6e4f]" : order.status === "pending" ? "bg-[#FFE0C2] text-[#cc6600]" : "bg-red-100 text-red-600"
                        }`}>{order.status}</span>
                      </div>
                    </div>
                    <div className="mt-3 space-y-2">
                      {order.orderItems.map((item) => (
                        <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FFF5EE] px-3 py-2">
                          <div>
                            <p className="font-sans text-xs font-bold text-[#4E0030]">{item.cardTitle}</p>
                            <p className="font-sans text-[11px] text-[#4E0030]/60">→ {item.recipientName} ({item.recipientEmail})</p>
                            {item.redemption && (
                              <div className="mt-1 space-y-0.5">
                                <div className="flex items-center gap-1">
                                  <p className="font-mono text-[10px] font-bold tracking-wider text-[#F10897]">{item.redemption.code}</p>
                                  <CopyCodeButton
                                    code={item.redemption.code}
                                    label="gift card code"
                                    size={12}
                                  />
                                </div>
                                <p className="font-sans text-[10px] text-[#4E0030]/65">
                                  {/* Map raw status to a clearer label for the admin.
                                      "active" with sessionsRemaining > 0 = card is live and bookable.
                                      "active" with sessionsRemaining = 0 = awaiting redemption (gift to other person).
                                      "redeemed" = user manually entered the code on /redeem.
                                      "cancelled" = order was refunded / failed. */}
                                  {item.redemption.status === "active" && item.redemption.sessionsRemaining > 0
                                    ? <span className="text-[#2d6e4f] font-bold">● Live — {item.redemption.sessionsRemaining} session{item.redemption.sessionsRemaining === 1 ? "" : "s"} available</span>
                                    : item.redemption.status === "active"
                                      ? <span className="text-[#cc6600] font-bold">● Awaiting redemption (recipient must enter code)</span>
                                      : item.redemption.status === "redeemed"
                                        ? <span className="text-[#7a1f5a] font-bold">● Redeemed — {item.redemption.sessionsUsed} of {(item.redemption.sessionsUsed + item.redemption.sessionsRemaining)} session{((item.redemption.sessionsUsed + item.redemption.sessionsRemaining) === 1) ? "" : "s"} used</span>
                                        : item.redemption.status === "cancelled"
                                          ? <span className="text-red-500 font-bold">● Cancelled / refunded</span>
                                          : <span className="text-[#4E0030]/60 font-bold">● {item.redemption.status}</span>}
                                </p>
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {item.emailSent ? (
                              <span className="inline-flex items-center gap-1 text-[10px] text-[#2d6e4f]"><CheckCircle2 className="h-3 w-3" /> Sent</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] text-red-400"><AlertCircle className="h-3 w-3" /> Not sent</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    {/* Confirm Transfer button — only shows for pending orders */}
                    {order.status === "pending" && (
                      <div className="mt-3 border-t border-maroon/10 pt-3">
                        <button
                          type="button"
                          onClick={() => confirmOrder(order.id)}
                          disabled={confirmingOrderId === order.id}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#2d6e4f] px-4 py-2.5 font-sans text-xs font-bold uppercase tracking-[0.12em] text-white shadow-sm transition-all hover:bg-[#245a3f] active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                        >
                          {confirmingOrderId === order.id ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2.5} />
                              Confirming...
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2.5} />
                              Confirm Transfer Received
                            </>
                          )}
                        </button>
                        <p className="mt-2 font-sans text-[11px] text-[#4E0030]/50">
                          Click this after you&apos;ve confirmed the bank transfer arrived in your account. This will mark the order as completed and send gift card emails to all recipients.
                        </p>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === "redemptions" && (
            <RedemptionsTab
              redemptions={redemptions}
              filter={redemptionFilter}
              setFilter={setRedemptionFilter}
              search={redemptionSearch}
              setSearch={setRedemptionSearch}
              updatingId={updatingRedemptionId}
              onUpdate={updateRedemption}
              buildWhatsAppLink={buildWhatsAppLink}
              formatDate={formatDate}
              formatDateTime={formatDateTime}
            />
          )}

          {activeTab === "bookings" && (
            <div className="space-y-3">
              {!bookings ? (
                <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-[#F10897]" /></div>
              ) : bookings.length === 0 ? (
                <EmptyState label="No bookings yet" />
              ) : (
                bookings.map((b) => (
                  <div key={b.id} className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-maroon/10 pb-3">
                      <div>
                        <p className="font-sans text-sm font-bold text-[#4E0030]">{b.sessionTitle}</p>
                        <p className="font-sans text-xs text-[#4E0030]/60">
                          <span className="font-mono">{b.bookingNumber}</span>
                          <CopyCodeButton
                            code={b.bookingNumber}
                            label="booking reference"
                            size={12}
                            className="ml-0.5 align-middle"
                          />
                          <span className="opacity-50"> ·</span> {b.user.name} ({b.user.email})
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-sans text-sm font-bold text-[#F10897]">{formatPrice(b.sessionPrice)}</p>
                        <p className="font-sans text-xs text-[#4E0030]/60">{b.therapistName}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-4 font-sans text-xs">
                      <span className="inline-flex items-center gap-1 text-[#4E0030]/70"><Calendar className="h-3.5 w-3.5" /> {formatDate(b.scheduledDate)}</span>
                      <span className="inline-flex items-center gap-1 text-[#4E0030]/70"><Clock className="h-3.5 w-3.5" /> {b.scheduledTime}</span>
                      <span className={`rounded-full px-2 py-0.5 font-bold uppercase ${
                        new Date(b.scheduledDate) > new Date() ? "bg-[#B5E1C3]/30 text-[#2d6e4f]" : "bg-[#E8B6D5]/30 text-[#7a1f5a]"
                      }`}>{new Date(b.scheduledDate) > new Date() ? "Upcoming" : "Past"}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === "users" && (
            <div className="space-y-3">
              {!users ? (
                <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-[#F10897]" /></div>
              ) : users.length === 0 ? (
                <EmptyState label="No users yet" />
              ) : (
                users.map((u) => (
                  <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F10897] font-sans text-sm font-bold text-white">
                        {u.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-sans text-sm font-bold text-[#4E0030]">{u.name}</p>
                        <p className="font-sans text-xs text-[#4E0030]/60">{u.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 font-sans text-xs text-[#4E0030]/70">
                      <span className="inline-flex items-center gap-1"><Package className="h-3.5 w-3.5" /> {u._count.orders} orders</span>
                      <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> {u._count.bookings} bookings</span>
                      <span className="inline-flex items-center gap-1"><Ticket className="h-3.5 w-3.5" /> {u._count.redemptions} codes</span>
                      <span className="text-[#4E0030]/40">{formatDateTime(u.createdAt)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === "settings" && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white p-5 shadow-sm sm:p-6">
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-[#F10897]" strokeWidth={2.5} />
                  <h3 className="font-fraunces text-lg font-bold text-[#4E0030]">Bank Transfer Details</h3>
                </div>
                <p className="mt-1 font-sans text-xs text-[#4E0030]/60">
                  These details are shown to customers on the checkout page and order confirmation page when they select bank transfer as the payment method.
                </p>

                <div className="mt-5 space-y-4">
                  <div>
                    <label className="block font-sans text-xs font-bold uppercase tracking-[0.14em] text-[#4E0030]/70">
                      Bank Name <span className="text-[#F10897]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={bankDetails.bankName}
                      onChange={(e) => setBankDetails({ ...bankDetails, bankName: e.target.value })}
                      placeholder="e.g. GTBank, Access Bank, Zenith Bank"
                      className="mt-2 h-12 w-full rounded-2xl border border-maroon/15 bg-white px-4 font-sans text-sm text-[#4E0030] placeholder:text-[#4E0030]/35 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-xs font-bold uppercase tracking-[0.14em] text-[#4E0030]/70">
                      Account Name <span className="text-[#F10897]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={bankDetails.accountName}
                      onChange={(e) => setBankDetails({ ...bankDetails, accountName: e.target.value })}
                      placeholder="e.g. Tare Wellness Enterprise Ltd"
                      className="mt-2 h-12 w-full rounded-2xl border border-maroon/15 bg-white px-4 font-sans text-sm text-[#4E0030] placeholder:text-[#4E0030]/35 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-xs font-bold uppercase tracking-[0.14em] text-[#4E0030]/70">
                      Account Number <span className="text-[#F10897]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={bankDetails.accountNumber}
                      onChange={(e) => setBankDetails({ ...bankDetails, accountNumber: e.target.value })}
                      placeholder="e.g. 0123456789"
                      maxLength={10}
                      className="mt-2 h-12 w-full rounded-2xl border border-maroon/15 bg-white px-4 font-mono text-sm font-bold text-[#4E0030] placeholder:font-sans placeholder:font-normal placeholder:text-[#4E0030]/35 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30"
                    />
                  </div>
                </div>

                {/* WhatsApp + Therapist */}
                <div className="mt-6 border-t border-maroon/10 pt-5">
                  <h4 className="font-sans text-sm font-bold text-[#4E0030]">Session Settings</h4>
                  <p className="mt-1 font-sans text-xs text-[#4E0030]/60">
                    These appear on the booking confirmation page and are used when creating bookings.
                  </p>

                  <div className="mt-4 space-y-4">
                    <div>
                      <label className="block font-sans text-xs font-bold uppercase tracking-[0.14em] text-[#4E0030]/70">
                        WhatsApp Number <span className="text-[#F10897]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={bankDetails.whatsappNumber}
                        onChange={(e) => setBankDetails({ ...bankDetails, whatsappNumber: e.target.value })}
                        placeholder="e.g. 2349036530892 (country code + number, no +)"
                        className="mt-2 h-12 w-full rounded-2xl border border-maroon/15 bg-white px-4 font-mono text-sm text-[#4E0030] placeholder:font-sans placeholder:text-[#4E0030]/35 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30"
                      />
                      <p className="mt-1 font-sans text-[11px] text-[#4E0030]/50">
                        Used for the &ldquo;Join via WhatsApp&rdquo; link on the booking confirmation page. Format: country code + number (e.g. 234 for Nigeria).
                      </p>
                    </div>
                    <div>
                      <label className="block font-sans text-xs font-bold uppercase tracking-[0.14em] text-[#4E0030]/70">
                        Default Therapist Name <span className="text-[#F10897]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={bankDetails.therapistName}
                        onChange={(e) => setBankDetails({ ...bankDetails, therapistName: e.target.value })}
                        placeholder="e.g. Dr. Sarah Thompson"
                        className="mt-2 h-12 w-full rounded-2xl border border-maroon/15 bg-white px-4 font-sans text-sm text-[#4E0030] placeholder:text-[#4E0030]/35 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30"
                      />
                      <p className="mt-1 font-sans text-[11px] text-[#4E0030]/50">
                        Shown as the default provider name when a user books a session (if no specific therapist is selected).
                      </p>
                    </div>
                  </div>
                </div>

                {/* Counselor Schedule */}
                <div className="mt-6 border-t border-maroon/10 pt-5">
                  <h4 className="font-sans text-sm font-bold text-[#4E0030]">Counselor Schedule</h4>
                  <p className="mt-1 font-sans text-xs text-[#4E0030]/60">
                    Enter available time slots for each day. Users will only see these slots when booking a session on the selected day. Leave blank for days the counselor is unavailable.
                  </p>

                  <div className="mt-4 space-y-3">
                    {DAYS.map((day) => (
                      <div key={day} className="flex items-center gap-3">
                        <span className="w-24 shrink-0 font-sans text-xs font-bold uppercase tracking-[0.1em] text-[#4E0030]/70">
                          {day.charAt(0).toUpperCase() + day.slice(1)}
                        </span>
                        <input
                          type="text"
                          value={schedule[day]?.join(", ") || ""}
                          onChange={(e) => {
                            const slots = e.target.value
                              .split(",")
                              .map((s) => s.trim())
                              .filter((s) => s.length > 0);
                            setSchedule({ ...schedule, [day]: slots });
                          }}
                          placeholder="e.g. 3:00 PM, 4:00 PM (or leave blank)"
                          className="h-10 flex-1 rounded-xl border border-maroon/15 bg-white px-3 font-sans text-sm text-[#4E0030] placeholder:text-[#4E0030]/35 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30"
                        />
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 font-sans text-[11px] text-[#4E0030]/50">
                    Separate time slots with commas. Format: &ldquo;3:00 PM, 4:00 PM&rdquo;. All times are in WAT (West Africa Time).
                  </p>
                </div>

                {/* ============ SOCIAL MEDIA LINKS ============ */}
                <div className="mt-5 rounded-2xl bg-white/60 p-4">
                  <h3 className="font-sans text-xs font-bold uppercase tracking-[0.18em] text-[#4E0030]/70">
                    Social Media Links
                  </h3>
                  <p className="mt-1 font-sans text-[11px] text-[#4E0030]/50">
                    These links appear in the website footer. Update them here anytime — changes take effect immediately.
                  </p>
                  <div className="mt-3 space-y-3">
                    <div>
                      <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.1em] text-[#4E0030]/60">
                        WhatsApp Link
                      </label>
                      <input
                        type="text"
                        value={bankDetails.whatsappLink}
                        onChange={(e) => setBankDetails({ ...bankDetails, whatsappLink: e.target.value })}
                        placeholder="https://wa.me/2348000000000"
                        className="mt-1 h-10 w-full rounded-lg border border-[#4E0030]/15 bg-white px-3 font-sans text-sm text-[#4E0030] focus:border-[#F10897] focus:outline-none focus:ring-1 focus:ring-[#F10897]/30"
                      />
                      <p className="mt-1 font-sans text-[10px] text-[#4E0030]/40">
                        Format: https://wa.me/2348000000000 (replace with your number, country code first, no +)
                      </p>
                    </div>
                    <div>
                      <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.1em] text-[#4E0030]/60">
                        Instagram Link
                      </label>
                      <input
                        type="text"
                        value={bankDetails.instagramLink}
                        onChange={(e) => setBankDetails({ ...bankDetails, instagramLink: e.target.value })}
                        placeholder="https://www.instagram.com/yourhandle"
                        className="mt-1 h-10 w-full rounded-lg border border-[#4E0030]/15 bg-white px-3 font-sans text-sm text-[#4E0030] focus:border-[#F10897] focus:outline-none focus:ring-1 focus:ring-[#F10897]/30"
                      />
                    </div>
                    <div>
                      <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.1em] text-[#4E0030]/60">
                        Threads Link
                      </label>
                      <input
                        type="text"
                        value={bankDetails.threadsLink}
                        onChange={(e) => setBankDetails({ ...bankDetails, threadsLink: e.target.value })}
                        placeholder="https://www.threads.net/@yourhandle"
                        className="mt-1 h-10 w-full rounded-lg border border-[#4E0030]/15 bg-white px-3 font-sans text-sm text-[#4E0030] focus:border-[#F10897] focus:outline-none focus:ring-1 focus:ring-[#F10897]/30"
                      />
                    </div>
                    <div>
                      <label className="block font-sans text-[11px] font-bold uppercase tracking-[0.1em] text-[#4E0030]/60">
                        X (Twitter) Link
                      </label>
                      <input
                        type="text"
                        value={bankDetails.twitterLink}
                        onChange={(e) => setBankDetails({ ...bankDetails, twitterLink: e.target.value })}
                        placeholder="https://x.com/yourhandle"
                        className="mt-1 h-10 w-full rounded-lg border border-[#4E0030]/15 bg-white px-3 font-sans text-sm text-[#4E0030] focus:border-[#F10897] focus:outline-none focus:ring-1 focus:ring-[#F10897]/30"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={saveBankDetails}
                  disabled={savingBank || !bankDetails.bankName.trim() || !bankDetails.accountName.trim() || !bankDetails.accountNumber.trim() || !bankDetails.whatsappNumber.trim() || !bankDetails.therapistName.trim()}
                  className="mt-5 inline-flex items-center justify-center gap-2 rounded-full bg-[#F10897] px-6 py-3 font-sans text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#d4007d] active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingBank ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.5} />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" strokeWidth={2.5} />
                      Save Changes
                    </>
                  )}
                </button>
                <p className="mt-3 font-sans text-[11px] text-[#4E0030]/50">
                  Changes take effect immediately on the checkout + order confirmation pages.
                </p>
              </div>

              {/* ============ DANGER ZONE ============ */}
              <div className="mt-6 rounded-2xl border-2 border-red-200 bg-red-50/50 p-5">
                <h3 className="font-fraunces text-lg font-bold text-red-700">Danger Zone</h3>
                <p className="mt-1 font-sans text-xs text-red-700/70">
                  Clear ALL data — every user, order, booking, and gift card redemption. This cannot be undone. Gift card types and settings are preserved.
                </p>
                {clearDataConfirm ? (
                  <div className="mt-4">
                    <p className="font-sans text-sm font-bold text-red-700">⚠️ Enter your confirmation code to proceed:</p>
                    <input
                      type="password"
                      value={clearDataText}
                      onChange={(e) => setClearDataText(e.target.value)}
                      placeholder="Enter code"
                      autoComplete="off"
                      className="mt-2 h-10 w-full rounded-lg border-2 border-red-200 bg-white px-3 font-mono text-sm font-bold text-red-700 placeholder:font-sans placeholder:font-normal placeholder:text-[#4E0030]/40 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-200"
                    />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleClearData}
                        disabled={!clearDataText || clearingData}
                        className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-5 py-2 font-sans text-xs font-bold uppercase tracking-[0.12em] text-white transition-all hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {clearingData ? (<><Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2.5} />Clearing...</>) : (<><Trash2 className="h-3.5 w-3.5" strokeWidth={2.5} />Permanently Delete All Data</>)}
                      </button>
                      <button
                        type="button"
                        onClick={handleForgotCode}
                        disabled={regeneratingCode}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white border border-red-300 px-4 py-2 font-sans text-xs font-semibold text-red-600 transition-all hover:bg-red-50 disabled:opacity-50"
                      >
                        {regeneratingCode ? (<><Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2.5} />Sending...</>) : (<>Forgot Code?</>)}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setClearDataConfirm(false); setClearDataText(""); }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#4E0030]/20 px-5 py-2 font-sans text-xs font-bold uppercase tracking-[0.12em] text-[#4E0030] transition-all hover:bg-[#FFF5EE]"
                      >
                        Cancel
                      </button>
                    </div>
                    <p className="mt-2 font-sans text-[11px] text-red-600/60">
                      Don't know the code? Click "Forgot Code?" and a new one will be emailed to the admin address.
                    </p>
                    {clearDataResult && (
                      <div className="mt-3 rounded-lg bg-white p-3">
                        <p className="font-sans text-xs font-bold text-[#2d6e4f]">✅ {clearDataResult.message}</p>
                        <p className="mt-1 font-sans text-[11px] text-[#4E0030]/60">
                          Deleted: {clearDataResult.deleted.bookings} bookings, {clearDataResult.deleted.redemptions} redemptions, {clearDataResult.deleted.orderItems} order items, {clearDataResult.deleted.orders} orders, {clearDataResult.deleted.users} users
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenDangerZone}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-red-600 px-5 py-2.5 font-sans text-xs font-bold uppercase tracking-[0.12em] text-white transition-all hover:bg-red-700 active:scale-95"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={2.5} />
                    Clear All Data
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function StatCard({ icon, label, value, color, textColor }: { icon: React.ReactNode; label: string; value: string; color: string; textColor: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <div className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${color} ${textColor}`}>{icon}</div>
      <p className="mt-2 font-fraunces text-xl font-bold text-[#4E0030]">{value}</p>
      <p className="font-sans text-xs text-[#4E0030]/60">{label}</p>
    </div>
  );
}

function InfoCard({ icon, title, value, subtitle }: { icon: React.ReactNode; title: string; value: string; subtitle: string }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF5EE] text-[#F10897]">{icon}</div>
        <div>
          <p className="font-sans text-xs font-bold uppercase tracking-wide text-[#4E0030]/60">{title}</p>
          <p className="font-fraunces text-2xl font-bold text-[#4E0030]">{value}</p>
          <p className="font-sans text-xs text-[#4E0030]/50">{subtitle}</p>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
      <p className="font-sans text-sm text-[#4E0030]/50">{label}</p>
    </div>
  );
}

// ============ REDEMPTIONS TAB ============
// The redemption queue. Each row represents a gift card that has been
// redeemed on /redeem (the redeemer entered their code + WhatsApp number)
// and is now waiting for the admin to contact them, schedule a session,
// and mark it completed.
//
// The admin's primary action on each row is "Message on WhatsApp" — a
// deep link to https://wa.me/<number>?text=<intro> that opens WhatsApp
// with a pre-filled intro message. The admin just has to hit send.
//
// The status dropdown lets the admin move the redemption through the
// scheduling workflow: pending → contacted → scheduled → completed.
// When the status moves to "contacted" the backend auto-stamps
// `contactedAt` so there's an audit trail of when the first message
// was sent.

function RedemptionsTab({
  redemptions,
  filter,
  setFilter,
  search,
  setSearch,
  updatingId,
  onUpdate,
  buildWhatsAppLink,
  formatDate,
  formatDateTime,
}: {
  redemptions: AdminRedemption[] | null;
  filter: SchedulingStatus | "all";
  setFilter: (f: SchedulingStatus | "all") => void;
  search: string;
  setSearch: (s: string) => void;
  updatingId: string | null;
  onUpdate: (
    id: string,
    patch: { schedulingStatus?: SchedulingStatus; adminNotes?: string | null; scheduledFor?: string | null },
  ) => Promise<void>;
  buildWhatsAppLink: (r: AdminRedemption) => string;
  formatDate: (iso: string) => string;
  formatDateTime: (iso: string) => string;
}) {
  const filterChips: { id: SchedulingStatus | "all"; label: string }[] = [
    { id: "all", label: "All" },
    { id: "pending", label: "Pending" },
    { id: "contacted", label: "Contacted" },
    { id: "scheduled", label: "Scheduled" },
    { id: "completed", label: "Completed" },
  ];

  return (
    <div className="space-y-4">
      {/* Filter + search bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {filterChips.map((chip) => (
            <button
              key={chip.id}
              onClick={() => setFilter(chip.id)}
              className={`rounded-full px-3.5 py-1.5 font-sans text-xs font-semibold transition-all ${
                filter === chip.id
                  ? "bg-[#4E0030] text-white shadow-sm"
                  : "bg-white text-[#4E0030]/70 hover:bg-blush/20"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search code, name, email, phone..."
          className="h-10 w-full rounded-full border border-maroon/15 bg-white px-4 font-sans text-sm text-[#4E0030] placeholder:text-[#4E0030]/35 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30 sm:w-72"
        />
      </div>

      {/* List */}
      {!redemptions ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-[#F10897]" />
        </div>
      ) : redemptions.length === 0 ? (
        <EmptyState
          label={
            filter === "pending"
              ? "No redemptions waiting on you — all caught up!"
              : filter === "all"
                ? "No redemptions yet. Redemptions appear here when a customer redeems their gift card on /redeem."
                : `No ${filter} redemptions.`
          }
        />
      ) : (
        <div className="space-y-3">
          {redemptions.map((r) => {
            const sStatus = (r.schedulingStatus || "pending") as SchedulingStatus;
            const meta = SCHEDULING_STATUS_META[sStatus] || SCHEDULING_STATUS_META.pending;
            const waLink = buildWhatsAppLink(r);
            const isUpdating = updatingId === r.id;
            // The redeemer is the user that redeemed the code on /redeem.
            // For guest checkout (no account), user is null — fall back to
            // the order item's recipientName/recipientEmail, then to the
            // order's buyer info as a last resort.
            const displayName = r.user?.name || r.orderItem?.recipientName || r.order?.buyerName || "Unknown";
            // Email priority: logged-in user's email > guest email captured on /redeem >
            // recipient email from the order item > buyer email from the order > "Unknown"
            const displayEmail = r.user?.email || r.guestEmail || r.orderItem?.recipientEmail || r.order?.buyerEmail || "Unknown";
            const isGuest = !r.user;

            return (
              <div key={r.id} className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
                {/* Top row: code + scheduling status + redeemed-at */}
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-maroon/10 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-mono text-sm font-bold tracking-wider text-[#F10897]">{r.code}</p>
                      <CopyCodeButton code={r.code} label="redemption code" size={12} />
                    </div>
                    <p className="mt-0.5 font-sans text-xs text-[#4E0030]/60">
                      {r.redeemedAt ? `Redeemed ${formatDateTime(r.redeemedAt)}` : "Not yet redeemed"}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-sans text-[10px] font-bold uppercase tracking-wide ${meta.badgeClass}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                      {meta.label}
                    </span>
                    {r.contactedAt && (
                      <p className="font-sans text-[10px] text-[#4E0030]/55">
                        <Clock className="mr-0.5 inline h-3 w-3 align-middle" />
                        Contacted {formatDate(r.contactedAt)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Middle row: redeemer info + gift card details */}
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <p className="font-sans text-xs font-bold uppercase tracking-[0.12em] text-[#4E0030]/55">
                      Redeemer
                    </p>
                    <p className="font-sans text-sm font-bold text-[#4E0030]">{displayName}</p>
                    <p className="font-sans text-xs text-[#4E0030]/70">
                      {displayEmail}
                      {isGuest && (
                        <span className="ml-1.5 inline-flex items-center rounded-full bg-[#BCE1F0]/40 px-1.5 py-0.5 font-sans text-[9px] font-bold uppercase tracking-wide text-[#1a4a6e]">
                          Guest
                        </span>
                      )}
                    </p>
                    <p className="inline-flex items-center gap-1.5 font-sans text-xs text-[#4E0030]/70">
                      <Phone className="h-3.5 w-3.5" />
                      <span className="font-mono">{r.phoneNumber || "—"}</span>
                    </p>
                  </div>
                  <div className="space-y-1.5 sm:text-right">
                    <p className="font-sans text-xs font-bold uppercase tracking-[0.12em] text-[#4E0030]/55">
                      Gift Card
                    </p>
                    <p className="font-sans text-sm font-bold text-[#4E0030]">
                      {r.orderItem?.cardTitle || "—"}
                    </p>
                    <p className="font-sans text-xs text-[#4E0030]/70">
                      {r.sessionsRemaining} of {r.sessionsUsed + r.sessionsRemaining} session{r.sessionsUsed + r.sessionsRemaining === 1 ? "" : "s"} remaining
                    </p>
                    {r.order && (
                      <p className="font-sans text-[10px] text-[#4E0030]/45">
                        Order <span className="font-mono">{r.order.orderNumber}</span> · purchased by {r.order.buyerName}
                      </p>
                    )}
                  </div>
                </div>

                {/* Scheduled-for date (only shown if set) */}
                {r.scheduledFor && (
                  <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#C7B2E2]/15 px-3 py-2">
                    <CalendarClock className="h-4 w-4 text-[#7a1f5a]" />
                    <p className="font-sans text-xs font-semibold text-[#7a1f5a]">
                      Session scheduled for {formatDateTime(r.scheduledFor)}
                    </p>
                  </div>
                )}

                {/* Action row: WhatsApp button + status dropdown */}
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-maroon/10 pt-3">
                  <a
                    href={waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#2d6e4f] px-4 py-2 font-sans text-xs font-bold uppercase tracking-[0.1em] text-white shadow-sm transition-all hover:bg-[#245a3f] active:scale-95"
                  >
                    <MessageCircle className="h-3.5 w-3.5" strokeWidth={2.5} />
                    Message on WhatsApp
                  </a>

                  <div className="inline-flex items-center gap-1.5">
                    <label
                      htmlFor={`status-${r.id}`}
                      className="font-sans text-[10px] font-bold uppercase tracking-[0.12em] text-[#4E0030]/55"
                    >
                      Status
                    </label>
                    <select
                      id={`status-${r.id}`}
                      value={sStatus}
                      disabled={isUpdating}
                      onChange={(e) => onUpdate(r.id, { schedulingStatus: e.target.value as SchedulingStatus })}
                      className="h-9 rounded-full border border-maroon/15 bg-white px-3 font-sans text-xs font-semibold text-[#4E0030] focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30 disabled:opacity-50"
                    >
                      {SCHEDULING_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {SCHEDULING_STATUS_META[s].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {isUpdating && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F10897]" />
                  )}
                </div>

                {/* Notes row — debounced save on blur */}
                <div className="mt-3">
                  <label
                    htmlFor={`notes-${r.id}`}
                    className="flex items-center gap-1.5 font-sans text-[10px] font-bold uppercase tracking-[0.12em] text-[#4E0030]/55"
                  >
                    <StickyNote className="h-3 w-3" />
                    Admin notes
                  </label>
                  <textarea
                    id={`notes-${r.id}`}
                    defaultValue={r.adminNotes || ""}
                    onBlur={(e) => {
                      const trimmed = e.target.value.trim();
                      // Only send PATCH if value actually changed.
                      if (trimmed !== (r.adminNotes || "")) {
                        onUpdate(r.id, { adminNotes: trimmed || null });
                      }
                    }}
                    placeholder="e.g. Rescheduled to Thu 4pm. Customer prefers weekends."
                    rows={2}
                    className="mt-1 w-full rounded-lg border border-maroon/15 bg-white px-3 py-2 font-sans text-xs text-[#4E0030] placeholder:text-[#4E0030]/35 focus:border-[#F10897] focus:outline-none focus:ring-1 focus:ring-[#F10897]/30"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Helper text at the bottom of the list */}
      {redemptions && redemptions.length > 0 && (
        <p className="mt-2 font-sans text-[11px] text-[#4E0030]/50">
          Click <span className="font-bold">Message on WhatsApp</span> to open WhatsApp with a pre-filled intro message. Update the <span className="font-bold">Status</span> after each step so the queue stays accurate. Notes save automatically when you click away.
        </p>
      )}
    </div>
  );
}
