"use client";

// ============================================================
// FEATURE FLAG: Paystack payments
// ============================================================
// When false, the checkout UI hides ALL Paystack-related UI (no card
// tab, no payment selector, no card input fields) and forces the
// Bank Transfer flow as the only visible payment method.
//
// All Paystack UI + API logic remains in the codebase, fully intact,
// shielded behind this flag. To re-enable Paystack later, set this to
// `true` and the card-tab UI + Paystack popup will reappear.
//
// NOTE: This is a UI flag only. The API route (/api/orders) has its
// own ENABLE_PAYSTACK constant that controls server-side Paystack
// verification. Both must be set to `true` to fully re-enable.
const ENABLE_PAYSTACK = false;
// ============================================================

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CreditCard,
  Building2,
  Lock,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Gift,
  User,
  Mail,
  MapPin,
  Check,
  Heart,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  formatCardNumber,
  formatExpiry,
  formatCVV,
  isValidCardNumber,
  isValidExpiry,
  isValidCVV,
} from "@/lib/validation";

const CARD_LOOKUP: Record<
  string,
  { title: string; price: number; sessions: number; gradient: string }
> = {
  one: {
    title: "Seed — One Session",
    price: 20000,
    sessions: 1,
    gradient: "from-[#E8D5F2] via-[#F5E3F0] to-[#FBD7E3]",
  },
  two: {
    title: "Root — Two Sessions",
    price: 39000,
    sessions: 2,
    gradient: "from-[#FFE0C2] via-[#FFD1DC] to-[#FDC4D6]",
  },
  three: {
    title: "Grove — Three Sessions",
    price: 57000,
    sessions: 3,
    gradient: "from-[#D6C7F2] via-[#E0CBF0] to-[#F0CFE6]",
  },
};

const STEPS = [
  { label: "Gift Card", href: "/gift-cards" },
  { label: "Details", href: "/recipient-details" },
  { label: "Recipient", href: "/recipient-details" },
  { label: "Review", href: "/cart-review" },
  { label: "Checkout", href: "/checkout" },
];

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.1, delayChildren: 0.05 },
  },
};

const itemUp = {
  hidden: { opacity: 0, y: 18 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
  },
};

function CheckoutContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const { recipients, user, clearCart, clearRecipients } = useStore();
  // When ENABLE_PAYSTACK is false, force paymentMethod to "transfer" —
  // the Bank Transfer UI is the only visible option.
  // When true, default to "card" (the existing behavior).
  const [paymentMethod, setPaymentMethod] = useState<"card" | "transfer">(
    ENABLE_PAYSTACK ? "card" : "transfer",
  );
  const [submitting, setSubmitting] = useState(false);

  // #1: Controlled card inputs with formatting
  const [cardholderName, setCardholderName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  // #4: Track touched fields for inline validation
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Billing name — auto-synced from cardholder name by default (most users
  // use the same name for both). User can uncheck "Same as cardholder" to
  // enter a different billing name.
  const [sameAsCardholder, setSameAsCardholder] = useState(true);
  const [billingName, setBillingName] = useState("");
  const [billingEmail, setBillingEmail] = useState("");
  const [billingStreet, setBillingStreet] = useState("");

  // Guest buyer details — captured when the user is NOT logged in.
  // Without these, the buyer can't receive the bank transfer instructions
  // email or any order notifications. For logged-in users, we use their
  // session name/email instead and these fields are unused.
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestEmailTouched, setGuestEmailTouched] = useState(false);

  // Auto-populate billingName from cardholderName when sameAsCardholder is true
  useEffect(() => {
    if (sameAsCardholder) {
      setBillingName(cardholderName);
    }
  }, [sameAsCardholder, cardholderName]);

  // Pre-populate cardholderName when user is logged in (saves typing for
  // returning users). For guests, the field stays empty + the form's
  // `required` attribute forces them to fill in their name + email.
  // NOTE: the billing-email input is uncontrolled (read via getElementById
  // at submit time), so we don't pre-populate it here. Returning users
  // will still see their email prefilled by the browser's autofill.
  useEffect(() => {
    if (user?.name && !cardholderName) {
      setCardholderName(user.name);
    }
  }, [user, cardholderName]);

  // #4: Inline validation helpers
  const isCardNumberValid = isValidCardNumber(cardNumber);
  const isExpiryValid = isValidExpiry(expiry);
  const isCvvValid = isValidCVV(cvv);
  const isCardholderValid = cardholderName.trim().length >= 2;

  const markTouched = (field: string) => setTouched((prev) => ({ ...prev, [field]: true }));

  const fieldError = (field: string, isValid: boolean) =>
    touched[field] && !isValid ? "border-red-400 focus:border-red-400 focus:ring-red-400/20" : "";

  // Set gradient — render + useEffect
  useMemo(() => {
    if (typeof document === "undefined") return;
    document.body.style.setProperty("--page-gradient-from", "#FFF5EE");
    document.body.style.setProperty("--page-gradient-to", "#FFF5EE");
  }, []);
  useEffect(() => {
    document.body.style.setProperty("--page-gradient-from", "#FFF5EE");
    document.body.style.setProperty("--page-gradient-to", "#FFF5EE");
    return () => {
      document.body.style.removeProperty("--page-gradient-from");
      document.body.style.removeProperty("--page-gradient-to");
    };
  }, []);

  // Auth gate REMOVED — guests can check out without signing in.
  // The order is created with buyerEmail only (userId null) — see the
  // corresponding change in /api/orders POST handler.

  // Parse cart + recipients
  const { cartItems, recipientRows } = useMemo(() => {
    const cartParam = searchParams.get("cart") ?? "";
    const rParam = searchParams.get("recipients") ?? "";

    const parsedCart = cartParam
      .split(",")
      .filter(Boolean)
      .map((s) => s.split(":"))
      .map(([id, qty]) => ({ id, qty: parseInt(qty, 10) || 0 }))
      .filter((c) => CARD_LOOKUP[c.id] && c.qty > 0);

    const parsedRecipients = rParam
      .split(",")
      .filter(Boolean)
      .map((s) => {
        const [uid, cardId, name, email] = s.split(":");
        return {
          uid,
          cardId,
          name: name && name !== "_" ? name : "",
          email: email && email !== "_" ? email : "",
        };
      });

    return {
      cartItems:
        parsedCart.length > 0
          ? parsedCart
          : useStore.getState().cart.map((c) => ({ id: c.cardId, qty: c.qty })),
      recipientRows:
        parsedRecipients.length > 0
          ? parsedRecipients
          : recipients.map((r) => ({
              uid: r.uid,
              cardId: r.cardId,
              name: r.name,
              email: r.email,
            })),
    };
  }, [searchParams, recipients]);

  const subtotal = cartItems.reduce(
    (sum, c) => sum + (CARD_LOOKUP[c.id]?.price ?? 0) * c.qty,
    0,
  );
  const fee = 0;
  const total = subtotal + fee;

  const primaryCard = cartItems[0];
  const primaryRecipient = recipientRows[0];

  // Build per-recipient gift rows for the carousel (enriched with note/occasion from the store)
  const giftRows = useMemo(() => {
    return recipientRows.map((r) => {
      const storeR = recipients.find((s) => s.uid === r.uid);
      const card = CARD_LOOKUP[r.cardId];
      return {
        uid: r.uid,
        cardId: r.cardId,
        name: r.name,
        email: r.email,
        note: storeR?.note ?? "",
        occasion: storeR?.occasion ?? "Just Because",
        cardTitle: card?.title ?? "Gift",
        cardPrice: card?.price ?? 0,
        cardSessions: card?.sessions ?? 1,
        cardGradient: card?.gradient ?? "from-[#FFF5EE] to-[#F5E8DC]",
      };
    });
  }, [recipientRows, recipients]);

  // Carousel state for the Gift Summary (only used if giftRows.length > 1)
  const [summaryIndex, setSummaryIndex] = useState(0);
  const safeSummaryIndex = Math.min(
    summaryIndex,
    Math.max(0, giftRows.length - 1),
  );

  const forwardQuery = useMemo(() => {
    const q = new URLSearchParams();
    const cartStr = cartItems.map((c) => `${c.id}:${c.qty}`).join(",");
    if (cartStr) q.set("cart", cartStr);
    q.set("total", String(total));
    const rStr = recipientRows
      .map((r) => `${r.uid}:${r.cardId}:${r.name || "_"}:${r.email || "_"}`)
      .join(",");
    if (rStr) q.set("recipients", rStr);
    q.set("method", paymentMethod);
    return q.toString();
  }, [cartItems, recipientRows, total, paymentMethod]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    // Validation is relaxed for development testing — the form submits regardless of field contents.
    // Required billing fields are read from the form (or fall back to placeholders) so the
    // order-confirmation page has real buyer data to display.

    setSubmitting(true);
    toast({
      title: "Processing payment",
      description: "Securing your gift — this won't take a moment.",
    });

    // Get buyer name + email:
    // - When ENABLE_PAYSTACK is true: read from the Billing Information form
    //   (the form is visible, user filled in their details)
    // - When ENABLE_PAYSTACK is false (bank transfer only, current state):
    //   the billing form is hidden. For logged-in users, use their session
    //   name/email. For guests, use the name + email they entered in the
    //   Guest Details form (required for guests — without an email we can't
    //   send them the bank transfer instructions).
    let buyerName: string;
    let buyerEmail: string;
    if (ENABLE_PAYSTACK) {
      const billingNameEl = document.getElementById("billing-name") as HTMLInputElement | null;
      const billingEmailEl = document.getElementById("billing-email") as HTMLInputElement | null;
      buyerName = billingNameEl?.value?.trim() || user?.name || "Guest Buyer";
      buyerEmail = billingEmailEl?.value?.trim() || user?.email || "guest@tarewell.com";
    } else if (user) {
      // Logged-in user — use their session info
      buyerName = user.name || "Guest Buyer";
      buyerEmail = user.email || "guest@tarewell.com";
    } else {
      // Guest checkout — use the guest details form (required fields).
      // The form has `required` HTML attributes so the browser blocks
      // submission if either is empty. We trim + lowercase email here as
      // a defensive normalization.
      buyerName = guestName.trim() || "Guest Buyer";
      buyerEmail = guestEmail.trim().toLowerCase() || "guest@tarewell.com";
    }

    // Build recipients payload from store data
    const storeRecipients = useStore.getState().recipients;
    const fallbackCardSlug = cartItems[0]?.id ?? "three";
    const recipientsPayload = (storeRecipients.length > 0
      ? storeRecipients.map((r) => ({
          cardSlug: r.cardId || fallbackCardSlug,
          recipientName: r.name || "Recipient",
          recipientEmail: r.email || "recipient@email.com",
          occasion: r.occasion || "Just Because",
          deliveryMode: r.deliveryMode,
          scheduledFor: null as string | null,
          personalNote: r.note || "",
        }))
      : recipientRows.map((r) => ({
          cardSlug: r.cardId || fallbackCardSlug,
          recipientName: r.name || "Recipient",
          recipientEmail: r.email || "recipient@email.com",
          occasion: "Just Because",
          deliveryMode: "now" as const,
          scheduledFor: null as string | null,
          personalNote: "",
        })));

    // Generate a unique Paystack transaction reference (used as fallback or for display)
    const txnRef = `TARE-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;

    try {
      // ============ PAYSTACK POPUP FLOW (card payments) ============
      // For card payments (only possible when ENABLE_PAYSTACK is true):
      //   open the Paystack popup → user pays → get reference → POST to /api/orders
      // For transfer payments (the only flow when ENABLE_PAYSTACK is false):
      //   POST directly (no Paystack) — order is created as "pending"
      let transactionReference: string | null = null;

      if (ENABLE_PAYSTACK && paymentMethod === "card") {
        transactionReference = txnRef;
        const paystackKey = process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY;

        if (!paystackKey) {
          // Demo mode — skip the popup, POST directly with the generated reference
          console.log("[checkout] Demo mode — skipping Paystack popup (NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY not set)");
        } else {
          // Real Paystack flow — open the popup
          await new Promise<void>((resolve, reject) => {
            const PaystackPop = (window as unknown as { PaystackPop?: {
              setup: (config: unknown) => { openIframe: () => void };
            } }).PaystackPop;

            if (!PaystackPop) {
              reject(new Error("Paystack failed to load. Please refresh the page and try again."));
              return;
            }

            const handler = PaystackPop.setup({
              key: paystackKey,
              email: buyerEmail,
              amount: total * 100, // Paystack expects kobo (NGN × 100)
              currency: "NGN",
              ref: transactionReference,
              metadata: {
                custom_fields: [
                  { display_name: "Buyer Name", variable_name: "buyer_name", value: buyerName },
                  { display_name: "Order Source", variable_name: "order_source", value: "tarewellness.com" },
                ],
              },
              callback: (response: { reference: string; status: string; trans: string }) => {
                if (response.status === "success" || response.reference) {
                  resolve();
                } else {
                  reject(new Error("Payment was not successful. Please try again."));
                }
              },
              onClose: () => {
                reject(new Error("Payment cancelled."));
              },
            });

            handler.openIframe();
          });
        }
      }

      // POST to /api/orders — for card payments, include the Paystack reference
      // so the server can verify the payment before creating the order.
      // For transfer payments (ENABLE_PAYSTACK=false), omit paystackReference
      // entirely (don't send null — keeps the payload clean).
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          buyerName,
          buyerEmail,
          paymentMethod,
          ...(transactionReference ? { paystackReference: transactionReference } : {}),
          recipients: recipientsPayload,
        }),
      });

      if (res.ok) {
        const order = await res.json();
        // Clear the cart + recipients — purchase is complete, the items are
        // now associated with the order in the DB, not the user's session cart.
        clearCart();
        clearRecipients();

        // Different confirmation messages for card vs bank transfer
        if (paymentMethod === "transfer") {
          toast({
            title: "Order placed!",
            description: `Check your email for bank transfer instructions. Order ${order.orderNumber}.`,
          });
        } else {
          toast({
            title: "Payment successful!",
            description: `Order ${order.orderNumber} confirmed.`,
          });
        }

        router.push(`/order-confirmation?id=${order.id}&orderNumber=${order.orderNumber}&method=${paymentMethod}`);
        return;
      }

      // API returned an error — surface it to the user with specific messages
      const errData = await res.json().catch(() => null);
      let errorMsg = "Payment failed. Please check your details and try again.";

      if (res.status === 401) {
        errorMsg = "Please sign in to complete your purchase.";
      } else if (res.status === 400) {
        errorMsg = errData?.details
          ? Object.values(errData.details).flat().join(" ")
          : "Some details are missing or invalid. Please check your form.";
      } else if (res.status === 409) {
        errorMsg = "This creates a duplicate order. Please refresh and try again.";
      } else if (res.status === 429) {
        errorMsg = "Too many requests. Please wait a moment and try again.";
      } else if (res.status >= 500) {
        errorMsg = "Our servers are having trouble. Please try again in a moment.";
      } else if (errData?.error) {
        errorMsg = errData.error;
      }

      throw new Error(errorMsg);
    } catch (error) {
      // #7: Specific error messages based on failure type
      const msg = error instanceof Error ? error.message : "Something went wrong. Please try again.";
      // Don't show a scary error toast for "Payment cancelled" — it's a user action
      if (msg === "Payment cancelled.") {
        toast({
          title: "Payment cancelled",
          description: "Your card was not charged. Try again when you're ready.",
        });
      } else {
        toast({
          title: msg.includes("sign in") ? "Authentication required" : "Payment failed",
          description: msg,
          variant: "destructive",
        });
      }
      setSubmitting(false);
      return;
    }
  };

  const formatPrice = (n: number) => `₦${n.toLocaleString()}`;

  return (
    <main className="relative flex flex-1 flex-col overflow-x-hidden">
      {/* Decorative blooms */}
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 top-20 h-72 w-72 rounded-full bg-[#B5E1C3]/25 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-20 top-40 h-72 w-72 rounded-full bg-[#E8B6D5]/20 blur-3xl"
      />

      {/* ============ GUEST BANNER (shown when not logged in) ============ */}
      {!user ? (
        <div className="mx-auto mb-4 flex w-full max-w-3xl items-center justify-between gap-3 rounded-2xl bg-[#FFF5EE] p-3 sm:p-4">
          <div className="flex items-center gap-2.5 text-xs text-[#4E0030]/80 sm:text-sm">
            <Lock className="h-4 w-4 shrink-0 text-[#F10897]" strokeWidth={2.5} />
            <span>
              <span className="font-semibold text-[#4E0030]">Checking out as guest.</span>{" "}
              Add your name + email below to receive your order confirmation.{" "}
              <Link
                href="/login?callbackUrl=/checkout"
                className="font-bold text-[#F10897] underline-offset-2 hover:underline"
              >
                Sign in
              </Link>{" "}
              to save your order history.
            </span>
          </div>
        </div>
      ) : null}

      {cartItems.length === 0 ? (
        <section className="relative flex flex-1 flex-col items-center justify-center px-5 py-20 text-center">
          <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-white shadow-[0_8px_30px_rgba(78,0,48,0.10)]">
            <Gift className="h-6 w-6 text-[#F10897]" strokeWidth={2.5} />
          </div>
          <h2 className="mt-4 font-fraunces text-2xl font-bold text-[#4E0030]">
            {searchParams.get("cart") ? "Your cart session has expired" : "Your cart is empty"}
          </h2>
          <p className="mt-2 max-w-sm font-sans text-sm text-[#4E0030]/70">
            {searchParams.get("cart")
              ? "Your cart data is no longer valid. Please start fresh by choosing a gift card."
              : "Choose a gift card first, then come back here to check out."}
          </p>
          <Link
            href="/gift-cards"
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-[#F10897] px-7 py-3.5 font-sans text-sm font-semibold text-white shadow-[0_10px_30px_rgba(78,0,48,0.25)] transition-all duration-200 hover:scale-[1.02] hover:bg-[#d4007d] active:scale-95"
          >
            <Gift className="h-4 w-4" strokeWidth={2.5} />
            Browse Gift Cards
          </Link>
        </section>
      ) : (
      <>

      {/* ============ HERO ============ */}
      <section className="relative w-full overflow-hidden px-5 pb-6 pt-6 sm:px-8 sm:pb-10 lg:px-12">
        <div className="relative mx-auto flex w-full max-w-6xl flex-col items-center text-center">
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-2 shadow-[0_4px_15px_rgba(78, 0, 48, 0.08)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-maroon" strokeWidth={2.5} />
            <span className="font-sans text-[11px] font-bold uppercase tracking-[0.18em] text-maroon sm:text-xs">
              Step 5 · Checkout
            </span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="mt-5 font-fraunces text-4xl font-extrabold leading-[1.05] tracking-tight bg-gradient-to-r from-[#2750D8] to-[#90AAFF] bg-clip-text text-transparent sm:text-5xl lg:text-6xl"
          >
            One Last Step!
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="mt-4 max-w-xl font-sans text-[15px] leading-relaxed text-maroon/85 sm:text-[17px]"
          >
            Secure your gift and we&apos;ll send it the moment payment is
            confirmed.
          </motion.p>

          {/* Demo mode banner — only visible when Paystack is enabled AND not configured.
              When ENABLE_PAYSTACK is false (current setting), we're using Bank Transfer
              only, so this demo-mode banner is irrelevant and hidden. */}
          {ENABLE_PAYSTACK && !process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.25 }}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#B5E1C3]/30 px-4 py-2"
            >
              <span className="text-base">🧪</span>
              <p className="font-sans text-xs font-semibold text-[#2d6e4f]">
                Demo Mode — no real payment charged. Add <span className="font-mono">PAYSTACK_PUBLIC_KEY</span> + <span className="font-mono">PAYSTACK_SECRET_KEY</span> env vars to enable real payments.
              </p>
            </motion.div>
          )}

          {/* Hero image */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="relative mt-6 aspect-[534/500] w-full max-w-[260px] sm:max-w-[300px] lg:max-w-[340px]"
          >
          <Image
              src="/hero-checkout.png"
              alt="A whimsical creature carefully sealing an envelope with a glowing wax seal"
              fill
              priority
              sizes="(max-width: 640px) 65vw, (max-width: 1024px) 300px, 340px"
              className="relative animate-float-slow object-contain transition-all duration-500 ease-out hover:scale-[1.02] hover:drop-shadow-[0_0_30px_rgba(219,39,119,0.35)]"
            />
          </motion.div>

          {/* Stepper */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="mt-6 w-full max-w-3xl"
          >
            <Stepper steps={STEPS} active={4} />
          </motion.div>
        </div>
      </section>

      {/* ============ TWO COLUMN CHECKOUT ============ */}
      <section className="relative w-full px-5 pb-10 sm:px-8 lg:px-12">
        <form
          id="checkout-form"
          onSubmit={handleSubmit}
          className="mx-auto grid w-full max-w-6xl gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-8"
        >
          {/* LEFT column */}
          <motion.div
            variants={container}
            initial="hidden"
            animate="show"
            className="flex flex-col gap-6"
          >
            {/* ============ GUEST DETAILS FORM ============ */}
            {/* Shown only when the user is not logged in. Captures the buyer's
                name + email so we can send them the bank transfer instructions,
                order confirmation, and gift card delivery emails — same
                notifications a signed-in user would get, just without an account.
                Hidden for logged-in users (we already have their info). */}
            {!user && (
              <motion.article
                variants={itemUp}
                className="rounded-3xl bg-white/85 p-5 shadow-[0_10px_40px_rgba(78, 0, 48, 0.10)] backdrop-blur-sm sm:p-6"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-sans text-xs font-bold uppercase tracking-[0.18em] text-maroon/70">
                    Your Details
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#BCE1F0]/40 px-2.5 py-1 font-sans text-[10px] font-bold uppercase tracking-[0.12em] text-[#1a4a6e]">
                    <User className="h-3 w-3" strokeWidth={2.5} />
                    Guest
                  </span>
                </div>
                <p className="mt-2 font-sans text-xs text-maroon/60">
                  We&apos;ll email your bank transfer instructions and order confirmation to this address. You won&apos;t need to create an account.
                </p>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="guest-name"
                      className="block font-sans text-xs font-bold uppercase tracking-[0.14em] text-maroon/70"
                    >
                      Full Name <span className="text-[#F10897]">*</span>
                    </label>
                    <div className="relative mt-2">
                      <User className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-maroon/40" strokeWidth={2.5} />
                      <input
                        id="guest-name"
                        type="text"
                        required
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Jane Doe"
                        autoComplete="name"
                        className="h-12 w-full rounded-2xl border border-maroon/15 bg-white pl-11 pr-4 font-sans text-sm text-maroon placeholder:text-maroon/40 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="guest-email"
                      className="block font-sans text-xs font-bold uppercase tracking-[0.14em] text-maroon/70"
                    >
                      Email Address <span className="text-[#F10897]">*</span>
                    </label>
                    <div className="relative mt-2">
                      <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-maroon/40" strokeWidth={2.5} />
                      <input
                        id="guest-email"
                        type="email"
                        required
                        value={guestEmail}
                        onChange={(e) => setGuestEmail(e.target.value)}
                        onBlur={() => setGuestEmailTouched(true)}
                        placeholder="you@example.com"
                        autoComplete="email"
                        className={`h-12 w-full rounded-2xl border bg-white pl-11 pr-4 font-sans text-sm text-maroon placeholder:text-maroon/40 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30 ${
                          guestEmailTouched && guestEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)
                            ? "border-red-400 focus:border-red-400 focus:ring-red-400/20"
                            : "border-maroon/15"
                        }`}
                      />
                    </div>
                    {guestEmailTouched && guestEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail) && (
                      <p className="mt-1 font-sans text-xs text-red-400">Please enter a valid email address.</p>
                    )}
                  </div>
                </div>
              </motion.article>
            )}

            {/* Payment Information */}
            <motion.article
              variants={itemUp}
              className="rounded-3xl bg-white/85 p-5 shadow-[0_10px_40px_rgba(78, 0, 48, 0.10)] backdrop-blur-sm sm:p-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-sans text-xs font-bold uppercase tracking-[0.18em] text-maroon/70">
                  Payment Information
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-blush px-2.5 py-1 font-sans text-[10px] font-bold uppercase tracking-[0.12em] text-[#F10897]">
                  <Lock className="h-3 w-3" strokeWidth={2.5} />
                  Secure
                </span>
              </div>

              {/* ============================================================ */}
              {/* PAYMENT METHOD UI                                            */}
              {/*                                                              */}
              {/* When ENABLE_PAYSTACK is true: render the Card/Bank Transfer   */}
              {/* tab selector (existing Paystack flow).                       */}
              {/*                                                              */}
              {/* When ENABLE_PAYSTACK is false (current): hide ALL payment    */}
              {/* selector UI. Render ONLY the Bank Transfer block directly —  */}
              {/* no tabs, no card option. The Paystack UI is preserved below  */}
              {/* inside the ENABLE_PAYSTACK conditional — flip the flag to    */}
              {/* bring it back.                                              */}
              {/* ============================================================ */}
              {ENABLE_PAYSTACK ? (
                <Tabs
                  value={paymentMethod}
                  onValueChange={(v) => setPaymentMethod(v as "card" | "transfer")}
                  className="mt-4"
                >
                  <TabsList className="grid w-full grid-cols-2 rounded-2xl bg-blush/60 p-1">
                    <TabsTrigger
                      value="card"
                      className="rounded-xl font-sans text-xs font-bold uppercase tracking-[0.12em] data-[state=active]:bg-[#4E0030] data-[state=active]:text-white"
                    >
                      <CreditCard className="h-3.5 w-3.5" strokeWidth={2.5} />
                      Card
                    </TabsTrigger>
                    <TabsTrigger
                      value="transfer"
                      className="rounded-xl font-sans text-xs font-bold uppercase tracking-[0.12em] data-[state=active]:bg-[#4E0030] data-[state=active]:text-white"
                    >
                      <Building2 className="h-3.5 w-3.5" strokeWidth={2.5} />
                      Bank Transfer
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="card" className="mt-4 space-y-4">
                    <div>
                      <label
                        htmlFor="cardholder"
                        className="block font-sans text-xs font-bold uppercase tracking-[0.14em] text-maroon/70"
                      >
                        Cardholder Name <span className="text-[#F10897]">*</span>
                      </label>
                      <div className="relative mt-2">
                        <User className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-maroon/40" strokeWidth={2.5} />
                        <input
                          id="cardholder"
                          type="text"
                          required
                          value={cardholderName}
                          onChange={(e) => setCardholderName(e.target.value)}
                          onBlur={() => markTouched("cardholder")}
                          placeholder="Name on card"
                          className={`h-12 w-full rounded-2xl border border-maroon/15 bg-white pl-11 pr-4 font-sans text-sm text-maroon placeholder:text-maroon/40 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30 ${fieldError("cardholder", isCardholderValid)}`}
                        />
                      </div>
                      {touched.cardholder && !isCardholderValid && (
                        <p className="mt-1 font-sans text-xs text-red-400">Please enter the name on your card.</p>
                      )}
                    </div>

                    {/* Paystack info panel — replaces the old card-number / expiry / CVV inputs.
                        Paystack's popup collects those details securely. */}
                    <div className="rounded-2xl border-2 border-dashed border-[#F10897]/30 bg-[#FCE4EC]/40 p-4">
                      <div className="flex items-start gap-3">
                        <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F10897] text-white">
                          <Lock className="h-4 w-4" strokeWidth={2.5} />
                        </div>
                        <div>
                          <p className="font-sans text-sm font-bold text-maroon">
                            Pay securely with Paystack
                          </p>
                          <p className="mt-1 font-sans text-xs leading-relaxed text-maroon/75">
                            When you click <strong>Complete Purchase</strong>, a secure Paystack popup will open for you to enter your card details. Your card information never touches our servers — it goes directly to Paystack.
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-2 font-sans text-[10px] font-semibold uppercase tracking-[0.12em] text-maroon/60">
                            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-1">
                              <CreditCard className="h-3 w-3" strokeWidth={2.5} /> Visa
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-1">
                              <CreditCard className="h-3 w-3" strokeWidth={2.5} /> Mastercard
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-1">
                              <CreditCard className="h-3 w-3" strokeWidth={2.5} /> Verve
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="transfer" className="mt-4">
                    <BankTransferBlock submitting={submitting} />
                  </TabsContent>
                </Tabs>
              ) : (
                // ============================================================
                // BANK TRANSFER ONLY (ENABLE_PAYSTACK === false)
                // ============================================================
                // No payment selector. Show the bank transfer block directly.
                // The Paystack card-tab UI is preserved above, shielded by
                // ENABLE_PAYSTACK — flip the flag to bring it back.
                // ============================================================
                <div className="mt-4">
                  <BankTransferBlock submitting={submitting} />
                </div>
              )}
            </motion.article>

            {/* Billing Information — only shown when Paystack is enabled.
                For bank transfer (ENABLE_PAYSTACK=false), the buyer's name +
                email are taken from their logged-in session instead — no
                billing form needed. */}
            {ENABLE_PAYSTACK && (
            <motion.article
              variants={itemUp}
              className="rounded-3xl bg-white/85 p-5 shadow-[0_10px_40px_rgba(78, 0, 48, 0.10)] backdrop-blur-sm sm:p-6"
            >
              <h2 className="font-sans text-xs font-bold uppercase tracking-[0.18em] text-maroon/70">
                Billing Information
              </h2>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="billing-name"
                      className="block font-sans text-xs font-bold uppercase tracking-[0.14em] text-maroon/70"
                    >
                      Full Name <span className="text-[#F10897]">*</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 font-sans text-[11px] text-maroon/70 select-none">
                      <input
                        type="checkbox"
                        checked={sameAsCardholder}
                        onChange={(e) => setSameAsCardholder(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-maroon/30 text-[#F10897] focus:ring-[#F10897]/30"
                      />
                      Same as cardholder
                    </label>
                  </div>
                  <div className="relative mt-2">
                    <User className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-maroon/40" strokeWidth={2.5} />
                    <input
                      id="billing-name"
                      type="text"
                      required
                      value={billingName}
                      onChange={(e) => {
                        // If user manually edits the field, uncheck "Same as cardholder"
                        if (sameAsCardholder) setSameAsCardholder(false);
                        setBillingName(e.target.value);
                      }}
                      placeholder="Your full name"
                      className="h-12 w-full rounded-2xl border border-maroon/15 bg-white pl-11 pr-4 font-sans text-sm text-maroon placeholder:text-maroon/40 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30 disabled:bg-maroon/5 disabled:text-maroon/60"
                      disabled={sameAsCardholder}
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="billing-email"
                    className="block font-sans text-xs font-bold uppercase tracking-[0.14em] text-maroon/70"
                  >
                    Email Address <span className="text-[#F10897]">*</span>
                  </label>
                  <div className="relative mt-2">
                    <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-maroon/40" strokeWidth={2.5} />
                    <input
                      id="billing-email"
                      type="email"
                      required
                      placeholder="you@example.com"
                      className="h-12 w-full rounded-2xl border border-maroon/15 bg-white pl-11 pr-4 font-sans text-sm text-maroon placeholder:text-maroon/40 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="billing-street"
                    className="block font-sans text-xs font-bold uppercase tracking-[0.14em] text-maroon/70"
                  >
                    Street Address <span className="text-[#F10897]">*</span>
                  </label>
                  <div className="relative mt-2">
                    <MapPin className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-maroon/40" strokeWidth={2.5} />
                    <input
                      id="billing-street"
                      type="text"
                      required
                      placeholder="123 Care Lane"
                      className="h-12 w-full rounded-2xl border border-maroon/15 bg-white pl-11 pr-4 font-sans text-sm text-maroon placeholder:text-maroon/40 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="billing-city"
                    className="block font-sans text-xs font-bold uppercase tracking-[0.14em] text-maroon/70"
                  >
                    City
                  </label>
                  <input
                    id="billing-city"
                    type="text"
                    placeholder="Lagos"
                    className="mt-2 h-12 w-full rounded-2xl border border-maroon/15 bg-white px-4 font-sans text-sm text-maroon placeholder:text-maroon/40 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30"
                  />
                </div>

                <div>
                  <label
                    htmlFor="billing-zip"
                    className="block font-sans text-xs font-bold uppercase tracking-[0.14em] text-maroon/70"
                  >
                    Postal Code
                  </label>
                  <input
                    id="billing-zip"
                    type="text"
                    placeholder="100001"
                    className="mt-2 h-12 w-full rounded-2xl border border-maroon/15 bg-white px-4 font-sans text-sm text-maroon placeholder:text-maroon/40 focus:border-[#F10897] focus:outline-none focus:ring-2 focus:ring-[#F10897]/30"
                  />
                </div>
              </div>
            </motion.article>
            )}

            {/* Trust badges */}
            <motion.div
              variants={itemUp}
              className="grid grid-cols-1 gap-3 sm:grid-cols-3"
            >
              {[
                {
                  icon: <Lock className="h-4 w-4" strokeWidth={2.5} />,
                  title: "256-bit SSL",
                  body: "Bank-grade encryption",
                },
                {
                  icon: <ShieldCheck className="h-4 w-4" strokeWidth={2.5} />,
                  title: "PCI Compliant",
                  body: "Card data never stored",
                },
                {
                  icon: <Heart className="h-4 w-4" strokeWidth={2.5} />,
                  title: "No Hidden Fees",
                  body: "What you see is what you pay",
                },
              ].map((b) => (
                <div
                  key={b.title}
                  className="rounded-2xl bg-white/80 p-3 text-center shadow-[0_6px_20px_rgba(78, 0, 48, 0.08)] backdrop-blur-sm"
                >
                  <div className="mx-auto inline-flex h-9 w-9 items-center justify-center rounded-full bg-blush text-[#F10897]">
                    {b.icon}
                  </div>
                  <p className="mt-2 font-sans text-[11px] font-bold uppercase tracking-[0.12em] text-maroon">
                    {b.title}
                  </p>
                  <p className="mt-0.5 font-sans text-[10px] text-maroon/60">
                    {b.body}
                  </p>
                </div>
              ))}
            </motion.div>
          </motion.div>

          {/* RIGHT column — Gift Summary (locked width) */}
          <motion.div variants={container} initial="hidden" animate="show" className="w-full">
            <motion.article
              variants={itemUp}
              className="sticky top-28 w-full max-w-md overflow-hidden rounded-3xl bg-white/85 p-5 shadow-[0_10px_40px_rgba(78, 0, 48, 0.10)] backdrop-blur-sm sm:p-6"
            >
              <h2 className="font-sans text-xs font-bold uppercase tracking-[0.18em] text-maroon/70">
                Gift Summary
                {giftRows.length > 1 && (
                  <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-blush px-2 py-0.5 font-sans text-[10px] font-bold uppercase tracking-[0.12em] text-[#F10897]">
                    <Gift className="h-2.5 w-2.5" strokeWidth={2.5} />
                    {safeSummaryIndex + 1} / {giftRows.length}
                  </span>
                )}
              </h2>

              {/* Carousel window — CSS transform, no mount/unmount (locked width) */}
              {giftRows.length > 0 && (
                <div className="relative mt-4 w-full overflow-hidden">
                  <div
                    className="flex transition-transform duration-[400ms] ease-in-out"
                    style={{
                      transform: `translateX(-${safeSummaryIndex * 100}%)`,
                    }}
                  >
                    {giftRows.map((g) => (
                      <div
                        key={g.uid}
                        className="w-full shrink-0"
                        aria-hidden={giftRows[safeSummaryIndex]?.uid !== g.uid}
                      >
                        {/* Thumbnail */}
                        <div
                          className={`relative flex aspect-[5/3] items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br ${g.cardGradient} p-5 shadow-[0_10px_30px_rgba(78, 0, 48, 0.18)]`}
                        >
                          {/* Small Tare logo */}
                          <Image
                            src="/logo.png"
                            alt="Tare logo"
                            width={28}
                            height={28}
                            className="absolute left-3 top-3 h-7 w-7 object-contain drop-shadow-[0_2px_4px_rgba(78, 0, 48, 0.2)]"
                          />
                          <div className="text-center">
                            <p className="font-fraunces text-xl font-bold text-maroon">
                              Tare Gift Card
                            </p>
                            <p className="mt-1 font-sans text-[10px] font-bold uppercase tracking-[0.22em] text-maroon/70">
                              {g.cardTitle}
                            </p>
                            <p className="mt-2 font-fraunces text-2xl font-extrabold text-maroon">
                              {formatPrice(g.cardPrice)}
                            </p>
                          </div>
                          <Gift
                            className="absolute right-4 top-4 h-6 w-6 text-maroon/40"
                            strokeWidth={2}
                          />
                        </div>

                        {/* Recipient details for this gift (truncated to prevent width expansion) */}
                        <div className="mt-4 space-y-2">
                          <div className="flex items-center justify-between font-sans text-sm">
                            <span className="shrink-0 text-maroon/70">Package</span>
                            <span className="ml-2 truncate font-bold text-maroon">
                              {g.cardTitle}
                            </span>
                          </div>
                          <div className="flex items-center justify-between font-sans text-sm">
                            <span className="shrink-0 text-maroon/70">Recipient</span>
                            <span className="ml-2 truncate font-bold text-maroon">
                              {g.name || "—"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between font-sans text-sm">
                            <span className="shrink-0 text-maroon/70">Email</span>
                            <span className="ml-2 max-w-[55%] truncate font-bold text-maroon">
                              {g.email || "—"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between font-sans text-sm">
                            <span className="shrink-0 text-maroon/70">Occasion</span>
                            <span className="ml-2 truncate font-bold text-maroon">
                              {g.occasion}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Navigation indicators — only if multiple gifts */}
              {giftRows.length > 1 && (
                <div className="mt-4 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSummaryIndex(Math.max(0, safeSummaryIndex - 1))}
                    disabled={safeSummaryIndex === 0}
                    aria-label="Previous gift"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#F10897] shadow-sm transition-all hover:bg-[#E8B6D5]/15 active:scale-90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
                  </button>
                  <div className="flex items-center gap-1.5">
                    {giftRows.map((g, i) => (
                      <button
                        key={g.uid}
                        type="button"
                        onClick={() => setSummaryIndex(i)}
                        aria-label={`Go to gift ${i + 1}`}
                        className={`h-2 rounded-full transition-all duration-300 ${
                          i === safeSummaryIndex
                            ? "w-6 bg-[#F10897]"
                            : "w-2 bg-maroon/25 hover:bg-maroon/40"
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSummaryIndex(Math.min(giftRows.length - 1, safeSummaryIndex + 1))}
                    disabled={safeSummaryIndex === giftRows.length - 1}
                    aria-label="Next gift"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#F10897] shadow-sm transition-all hover:bg-[#E8B6D5]/15 active:scale-90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
                  </button>
                </div>
              )}

              <ul className="mt-4 space-y-2 border-t border-maroon/10 pt-4 font-sans text-sm">
                <li className="flex items-center justify-between">
                  <span className="text-maroon/70">Subtotal</span>
                  <span className="font-bold tabular-nums text-maroon">
                    {formatPrice(subtotal)}
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="text-maroon/70">Processing Fee</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F10897]/10 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-[#F10897]">
                    Free
                  </span>
                </li>
              </ul>

              <div className="mt-4 flex items-center justify-between border-t border-maroon/15 pt-4">
                <span className="font-sans text-xs font-bold uppercase tracking-[0.14em] text-maroon/70">
                  Total Due
                </span>
                <span className="font-fraunces text-2xl font-extrabold tabular-nums text-maroon">
                  {formatPrice(total)}
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="group mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#F10897] px-6 py-3.5 font-sans text-sm font-semibold text-white shadow-[0_10px_30px_rgba(78, 0, 48, 0.25)] transition-all duration-200 hover:scale-[1.02] hover:bg-[#d4007d] active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {submitting ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Processing payment & email…
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" strokeWidth={2.5} />
                    Complete Purchase — {formatPrice(total)}
                  </>
                )}
              </button>

              <p className="mt-3 inline-flex w-full items-center justify-center gap-1.5 font-sans text-[11px] text-maroon/60">
                <Lock className="h-3 w-3" strokeWidth={2.5} />
                Your payment is processed over a secure connection.
              </p>
            </motion.article>
          </motion.div>
        </form>
      </section>

      {/* ============ BOTTOM NAV ============ */}
      <section className="relative w-full px-5 pb-12 sm:px-8 lg:px-12">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-3 sm:flex-row sm:justify-between">
          <Link
            href="/cart-review"
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white border-[0.3px] border-[#F10897] px-7 py-3.5 font-sans text-sm font-semibold text-[#F10897] shadow-[0_8px_24px_rgba(78, 0, 48, 0.12)] transition-all duration-200 hover:scale-[1.02] hover:bg-[#E8B6D5]/15 active:scale-95 sm:w-auto"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
            Cart Review
          </Link>
          <p className="font-sans text-xs text-maroon/60 sm:text-sm">
            Ready to complete your purchase? Use the button above.
          </p>
        </div>
      </section>
      </>
      )}
    </main>
  );
}

// ============================================================
// BANK TRANSFER BLOCK
// ============================================================
// Reusable component for the bank transfer checkout section.
// Renders:
//   - Bank details card (Bank Name, Account Name, Account Number)
//   - "I've Made the Transfer" button (submits the form)
//   - Trust signal copy
//
// Used in two contexts:
//   1. When ENABLE_PAYSTACK is true: rendered inside the "transfer" tab
//      (user can switch between Card and Bank Transfer)
//   2. When ENABLE_PAYSTACK is false: rendered directly (no tab selector)
//      — Bank Transfer is the only visible payment option
// ============================================================
function BankTransferBlock({ submitting }: { submitting: boolean }) {
  const [bankDetails, setBankDetails] = useState({
    bankName: "Loading...",
    accountName: "Loading...",
    accountNumber: "Loading...",
  });

  useEffect(() => {
    fetch("/api/settings/bank-details")
      .then((r) => r.json())
      .then((data) => {
        setBankDetails({
          bankName: data.bankName || "Tare Bank",
          accountName: data.accountName || "Tare Wellness",
          accountNumber: data.accountNumber || "0000000000",
        });
      })
      .catch(() => {});
  }, []);

  return (
    <div className="rounded-2xl bg-blush/40 p-4 ring-1 ring-maroon/10">
      <p className="font-sans text-sm text-maroon/80">
        You&apos;ll receive an email with our bank details and a
        unique reference. Your gift is delivered the moment your
        transfer clears (usually within 1 business hour).
      </p>
      <div className="mt-3 space-y-2 rounded-xl bg-white/80 p-3 font-sans text-sm ring-1 ring-maroon/15">
        <div className="flex justify-between gap-2">
          <span className="shrink-0 text-maroon/60">Bank</span>
          <span className="truncate font-bold text-maroon">{bankDetails.bankName}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="shrink-0 text-maroon/60">Account Name</span>
          <span className="truncate font-bold text-maroon">{bankDetails.accountName}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="shrink-0 text-maroon/60">Account Number</span>
          <span className="font-mono font-bold text-maroon break-all">
            {bankDetails.accountNumber}
          </span>
        </div>
      </div>
      <p className="mt-3 inline-flex items-center gap-1.5 font-sans text-[11px] text-maroon/60">
        <CheckCircle2 className="h-3.5 w-3.5 text-[#F10897]" strokeWidth={2.5} />
        No transfer fee from your bank.
      </p>
      {/* "I've Made the Transfer" button — submits the form which
          creates the order as PENDING (awaiting manual confirmation). */}
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          const form = document.getElementById("checkout-form") as HTMLFormElement;
          if (form) {
            // Set a hidden flag so the submit handler knows it's a transfer confirmation
            const hiddenInput = document.createElement("input");
            hiddenInput.type = "hidden";
            hiddenInput.name = "transferConfirmed";
            hiddenInput.value = "true";
            form.appendChild(hiddenInput);
            form.requestSubmit();
          }
        }}
        disabled={submitting}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#4E0030] px-6 py-3.5 font-sans text-sm font-semibold text-white shadow-[0_8px_24px_rgba(78,0,48,0.20)] transition-all duration-200 hover:scale-[1.02] hover:bg-[#3a0024] active:scale-95 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {submitting ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            Processing…
          </>
        ) : (
          <>
            <Building2 className="h-4 w-4" strokeWidth={2.5} />
            I&apos;ve Made the Transfer
          </>
        )}
      </button>
      <p className="mt-2 text-center font-sans text-[11px] text-maroon/50">
        Your gift card is sent the moment we confirm your transfer.
      </p>
    </div>
  );
}

function Stepper({
  steps,
  active,
}: {
  steps: { label: string; href: string }[];
  active: number;
}) {
  return (
    <ol className="flex items-start justify-between gap-1 rounded-2xl bg-white/70 p-3 shadow-[0_8px_30px_rgba(78, 0, 48, 0.08)] backdrop-blur-sm">
      {steps.map((step, i) => {
        const isDone = i < active;
        const isActive = i === active;
        return (
          <li
            key={step.label}
            className="relative flex flex-1 flex-col items-center gap-2 text-center"
          >
            {i > 0 && (
              <span
                className={`absolute top-[13px] right-1/2 h-0.5 w-full ${
                  isDone || isActive ? "bg-[#F10897]" : "bg-maroon/15"
                }`}
                aria-hidden
              />
            )}
            <span
              className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-sans text-[11px] font-bold leading-none transition-colors ${
                isActive
                  ? "bg-[#F10897] text-white shadow-[0_4px_12px_rgba(241,8,151,0.4)]"
                  : isDone
                    ? "bg-[#4E0030] text-white"
                    : "bg-maroon/10 text-maroon/60"
              }`}
            >
              {isDone ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : i + 1}
            </span>
            <span
              className={`font-sans text-[10px] font-bold uppercase leading-tight tracking-[0.1em] ${
                isActive
                  ? "text-[#F10897]"
                  : isDone
                    ? "text-maroon"
                    : "text-maroon/50"
              }`}
            >
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center font-sans text-maroon">
          Loading…
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
