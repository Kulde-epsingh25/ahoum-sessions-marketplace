import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CalendarPlus,
  Check,
  Loader2,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch, ApiError, getAccessToken } from "../api/client";
import { formatLocalDateTime, formatPrice, type BookingItem } from "../api/types";
import { Button } from "./ui/button";
import { cn } from "../lib/utils";

interface PaymentModalProps {
  booking: BookingItem;
  onClose: () => void;
  onSuccess: () => void;
}

type CheckoutStep = "review" | "confirming" | "confirmed";

const TOTAL_HOLD_MS = 3 * 60 * 1000;
const RING_SIZE = 56;
const RING_STROKE = 3.5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function getRefundCutoffIso(startsAtIso: string, cutoffHours: number): string {
  const startMs = new Date(startsAtIso).getTime();
  return new Date(startMs - cutoffHours * 60 * 60 * 1000).toISOString();
}

export function PaymentModal({ booking, onClose, onSuccess }: PaymentModalProps) {
  const navigate = useNavigate();
  const [step, setStep] = useState<CheckoutStep>("review");
  const [busy, setBusy] = useState(false);
  const [pollWarning, setPollWarning] = useState<string | null>(null);
  const [calendarBusy, setCalendarBusy] = useState(false);

  const [remainingMs, setRemainingMs] = useState(() =>
    booking.hold_expires_at
      ? Math.max(0, new Date(booking.hold_expires_at).getTime() - Date.now())
      : TOTAL_HOLD_MS
  );

  const completedRef = useRef(false);
  const releasedRef = useRef(false);
  const verifyingRef = useRef(false);
  const isRealRazorpay = Boolean(booking.razorpay_key_id);

  // Calm 1-second hold countdown ring
  useEffect(() => {
    if (step === "confirmed" || !booking.hold_expires_at) return;
    const tick = () => {
      setRemainingMs(Math.max(0, new Date(booking.hold_expires_at!).getTime() - Date.now()));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [booking.hold_expires_at, step]);

  // Best-effort seat release (keepalive works even on tab close / navigation)
  const releaseHoldKeepalive = useCallback(() => {
    if (completedRef.current || releasedRef.current || verifyingRef.current) return;
    releasedRef.current = true;
    const token = getAccessToken();
    fetch(`/api/bookings/${booking.id}/cancel`, {
      method: "POST",
      credentials: "include",
      keepalive: true,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).catch(() => {});
  }, [booking.id]);

  const handleClose = useCallback(async () => {
    // If already confirmed or currently verifying payment, never cancel the booking
    if (completedRef.current || verifyingRef.current || step === "confirming" || step === "confirmed") {
      onClose();
      return;
    }
    if (releasedRef.current) {
      onClose();
      return;
    }
    releasedRef.current = true;
    try {
      await apiFetch(`/api/bookings/${booking.id}/cancel`, { method: "POST" });
      toast.info("Seat hold released so others can book.");
    } catch {
      // Ignore if already expired or cancelled
    }
    onClose();
  }, [booking.id, onClose, step]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    const onPageHide = () => releaseHoldKeepalive();
    const onPopState = () => releaseHoldKeepalive();

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("popstate", onPopState);
    };
  }, [handleClose, releaseHoldKeepalive]);

  // Poll booking status until backend confirms — never claim success early
  const pollUntilConfirmed = useCallback(async (): Promise<boolean> => {
    const maxAttempts = 12;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        const list = await apiFetch<BookingItem[]>("/api/bookings?when=active");
        const current = list.find((b) => b.id === booking.id);
        if (current?.status === "confirmed") {
          return true;
        }
        if (current && current.status !== "held") {
          setPollWarning(
            `Booking status updated to ${current.status.replace("_", " ")}. Check your bookings for details.`
          );
          return false;
        }
      } catch {
        // Retry quietly while confirming
      }
      await new Promise((r) => window.setTimeout(r, 1500));
    }
    setPollWarning(
      "Confirmation is taking slightly longer than usual. Your payment is safe—please check My Bookings in a moment."
    );
    return false;
  }, [booking.id]);

  const finalizeVerification = useCallback(
    async (payload: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }) => {
      verifyingRef.current = true;
      setPollWarning(null);
      setStep("confirming");
      try {
        const result = await apiFetch<BookingItem>(`/api/bookings/${booking.id}/verify-payment`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        if (result.status === "confirmed") {
          completedRef.current = true;
          verifyingRef.current = false;
          setStep("confirmed");
          onSuccess();
          return;
        }
        const confirmed = await pollUntilConfirmed();
        if (confirmed) {
          completedRef.current = true;
          setStep("confirmed");
          onSuccess();
        }
      } catch (err) {
        verifyingRef.current = false;
        setStep("review");
        toast.error(err instanceof ApiError ? err.message : "Could not verify payment.");
      }
    },
    [booking.id, onSuccess, pollUntilConfirmed]
  );

  const startPayment = async () => {
    setBusy(true);
    try {
      const orderId = booking.razorpay_order_id || `order_dev_${booking.id.slice(0, 12)}`;
      if (isRealRazorpay && typeof window !== "undefined") {
        await new Promise<void>((resolve, reject) => {
          if ((window as unknown as Record<string, unknown>).Razorpay) {
            resolve();
            return;
          }
          const s = document.createElement("script");
          s.src = "https://checkout.razorpay.com/v1/checkout.js";
          s.onload = () => resolve();
          s.onerror = () => reject(new Error("Could not load Razorpay checkout."));
          document.body.appendChild(s);
        });

        const RazorpayCtor = (
          window as unknown as { Razorpay: new (opts: unknown) => { open: () => void } }
        ).Razorpay;
        const rzp = new RazorpayCtor({
          key: booking.razorpay_key_id,
          amount: booking.price_paise,
          currency: "INR",
          name: "Ahoum",
          description: booking.session_title,
          order_id: orderId,
          modal: {
            ondismiss: () => {
              if (!verifyingRef.current && !completedRef.current) {
                handleClose();
              }
            },
          },
          handler: async (resp: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            await finalizeVerification(resp);
          },
          theme: { color: "#3E493A" },
        });
        rzp.open();
        setBusy(false);
        return;
      }

      // Clearly labeled Local Dev Test Payment Simulator (allowed only when ALLOW_DEV_LOGIN=1)
      await finalizeVerification({
        razorpay_order_id: orderId,
        razorpay_payment_id: `pay_dev_${Date.now()}`,
        razorpay_signature: "dev_simulated_signature",
      });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not start payment.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddToCalendar = async () => {
    setCalendarBusy(true);
    try {
      const token = getAccessToken();
      const res = await fetch(`/api/bookings/${booking.id}/calendar.ics`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Calendar download failed.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ahoum-session-${booking.id.slice(0, 8)}.ics`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Calendar invite downloaded.");
    } catch {
      toast.error("Could not download calendar invite right now.");
    } finally {
      setCalendarBusy(false);
    }
  };

  const totalSec = Math.floor(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = String(totalSec % 60).padStart(2, "0");
  const holdFraction = Math.min(1, Math.max(0, remainingMs / TOTAL_HOLD_MS));
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - holdFraction);
  const holdUrgent = remainingMs > 0 && remainingMs <= 60_000;
  const holdExpired = remainingMs <= 0;

  const refundCutoffIso = getRefundCutoffIso(
    booking.starts_at_booked || booking.session_starts_at,
    booking.cutoff_hours
  );
  const cutoffPassed = new Date(refundCutoffIso).getTime() <= Date.now();

  const steps: { key: CheckoutStep; label: string }[] = [
    { key: "review", label: "Review" },
    { key: "confirming", label: "Pay" },
    { key: "confirmed", label: "Confirmed" },
  ];
  const stepIndex = steps.findIndex((s) => s.key === step);

  return (
    <div
      className="animate-overlay fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="animate-enter w-full max-w-md overflow-hidden rounded-t-[20px] border border-linen bg-white shadow-lift sm:rounded-[20px]">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-ivory bg-cream px-6 py-4">
          <div className="min-w-0">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-olive">
              {step === "confirmed"
                ? "Seat confirmed"
                : isRealRazorpay
                  ? "Razorpay Checkout"
                  : "Test Mode Checkout"}
            </span>
            <h2 id="payment-modal-title" className="mt-0.5 font-serif text-2xl text-ink">
              {step === "review" && "Review your booking"}
              {step === "confirming" && "We are confirming"}
              {step === "confirmed" && "You are all set"}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={step === "confirmed" ? "Close confirmation" : "Cancel and release seat"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-stone-500 transition-smooth hover:bg-ivory hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* 3-Step Indicator: Review · Pay · Confirmed */}
        <div className="border-b border-ivory bg-white px-6 py-3">
          <ol className="flex items-center justify-between text-xs" aria-label="Checkout steps">
            {steps.map((s, idx) => {
              const done = idx < stepIndex || step === "confirmed";
              const active = idx === stepIndex;
              return (
                <li key={s.key} className="flex items-center gap-2">
                  <span
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
                      done
                        ? "bg-forest text-cream"
                        : active
                          ? "border border-forest bg-ivory text-forest"
                          : "border border-linen bg-white text-stone-400"
                    )}
                  >
                    {done && idx < stepIndex ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      idx + 1
                    )}
                  </span>
                  <span
                    className={cn(
                      "font-medium",
                      active || done ? "text-ink" : "text-stone-400"
                    )}
                  >
                    {s.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="p-6">
          {/* STEP 1: REVIEW */}
          {step === "review" && (
            <div className="space-y-5">
              {/* Calm hold countdown ring + summary */}
              <div className="flex items-center gap-4 rounded-[14px] border border-linen bg-ivory p-4">
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
                  <svg
                    width={RING_SIZE}
                    height={RING_SIZE}
                    viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
                    className="-rotate-90"
                    aria-hidden="true"
                  >
                    <circle
                      cx={RING_SIZE / 2}
                      cy={RING_SIZE / 2}
                      r={RING_RADIUS}
                      fill="none"
                      stroke="#E9E0D2"
                      strokeWidth={RING_STROKE}
                    />
                    <circle
                      cx={RING_SIZE / 2}
                      cy={RING_SIZE / 2}
                      r={RING_RADIUS}
                      fill="none"
                      stroke={holdUrgent || holdExpired ? "#A87358" : "#3E493A"}
                      strokeWidth={RING_STROKE}
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={strokeDashoffset}
                    />
                  </svg>
                  <span
                    className={cn(
                      "absolute text-xs font-semibold tabular-nums",
                      holdUrgent || holdExpired ? "text-terracotta-600" : "text-forest"
                    )}
                  >
                    {holdExpired ? "0:00" : `${mins}:${secs}`}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="truncate font-serif text-xl text-ink">
                    {booking.session_title}
                  </div>
                  <div className="mt-0.5 text-xs text-stone-600">
                    {holdExpired
                      ? "Your hold expired. Close to refresh availability."
                      : "Seat held while you complete payment."}
                  </div>
                </div>
              </div>

              {/* Price & Refund Cutoff Details */}
              <dl className="divide-y divide-ivory rounded-[14px] border border-linen bg-white text-sm">
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-stone-600">Session fee</dt>
                  <dd className="font-serif text-xl font-semibold text-forest">
                    {formatPrice(booking.price_paise)}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-stone-600">Full refund cutoff</dt>
                  <dd
                    className={cn(
                      "text-xs font-medium",
                      cutoffPassed ? "text-terracotta-600" : "text-ink"
                    )}
                  >
                    {cutoffPassed
                      ? "Cutoff passed (non-refundable)"
                      : formatLocalDateTime(refundCutoffIso)}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-stone-600">Session time</dt>
                  <dd className="text-xs font-medium text-ink">
                    {formatLocalDateTime(booking.session_starts_at)}
                  </dd>
                </div>
              </dl>

              <p className="text-xs leading-relaxed text-stone-600">
                {isRealRazorpay
                  ? "Razorpay Checkout lets you choose UPI, cards, net banking, or wallets securely on the next step."
                  : "Local development mode: no Razorpay keys are configured in .env, so continuing simulates a verified payment without charging a card."}
              </p>

              <div className="flex items-center gap-2 text-xs text-stone-500">
                <ShieldCheck className="h-4 w-4 shrink-0 text-forest" aria-hidden="true" />
                <span>Verified server-side before confirming your seat.</span>
              </div>

              <div className="space-y-2">
                <Button
                  type="button"
                  size="lg"
                  loading={busy}
                  disabled={holdExpired}
                  onClick={startPayment}
                  className="w-full"
                >
                  {isRealRazorpay
                    ? `Continue to Pay ${formatPrice(booking.price_paise)}`
                    : `Simulate Payment (${formatPrice(booking.price_paise)})`}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={handleClose}
                  className="w-full text-stone-600"
                >
                  Back & release seat
                </Button>
              </div>
            </div>
          )}

          {/* STEP 2: CONFIRMING / POLLING (NEVER CLAIM SUCCESS EARLY) */}
          {step === "confirming" && (
            <div className="space-y-4 py-6 text-center" aria-live="polite">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ivory text-forest">
                <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-serif text-2xl font-medium text-ink">
                  We are confirming your payment
                </h3>
                <p className="mx-auto max-w-xs text-sm leading-relaxed text-stone-600">
                  {pollWarning ??
                    "Please stay on this page for a moment while we verify the payment with the server."}
                </p>
              </div>
              {pollWarning && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    onClose();
                    navigate("/dashboard");
                  }}
                >
                  View bookings
                </Button>
              )}
            </div>
          )}

          {/* STEP 3: CONFIRMED */}
          {step === "confirmed" && (
            <div className="space-y-5 py-2 text-center" aria-live="polite">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-ivory">
                <svg
                  width="36"
                  height="36"
                  viewBox="0 0 36 36"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M8 18.5L15 25.5L28 11.5"
                    stroke="#3E493A"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="animate-draw-check"
                    style={{ strokeDasharray: 34, strokeDashoffset: 0 }}
                  />
                </svg>
              </div>

              <div className="space-y-1">
                <h3 className="font-serif text-3xl font-medium text-ink">Booking confirmed</h3>
                <p className="text-sm text-stone-600">
                  Your seat for <strong className="text-ink">{booking.session_title}</strong> is
                  reserved. Your meeting link is now unlocked in your booking details.
                </p>
              </div>

              <div className="space-y-2.5 pt-2">
                <Button
                  type="button"
                  size="lg"
                  leftIcon={<CalendarPlus className="h-4 w-4" aria-hidden="true" />}
                  loading={calendarBusy}
                  onClick={handleAddToCalendar}
                  className="w-full"
                >
                  Add to calendar
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={() => {
                    onClose();
                    navigate("/dashboard");
                  }}
                  className="w-full"
                >
                  View booking
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
