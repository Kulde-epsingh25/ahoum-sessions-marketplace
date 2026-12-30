import { useCallback, useEffect, useRef, useState } from "react";
import { CreditCard, Landmark, ShieldCheck, Smartphone, X } from "lucide-react";
import { toast } from "sonner";
import { apiFetch, ApiError, getAccessToken } from "../api/client";
import { formatPrice, type BookingItem } from "../api/types";
import { Button } from "./ui/button";
import { cn } from "../lib/utils";

interface PaymentModalProps {
  booking: BookingItem;
  onClose: () => void;
  onSuccess: () => void;
}

const METHODS = [
  { id: "upi", label: "UPI (GPay, PhonePe, Paytm)", icon: Smartphone },
  { id: "card", label: "Credit / Debit Card", icon: CreditCard },
  { id: "netbanking", label: "Net Banking", icon: Landmark },
] as const;

export function PaymentModal({ booking, onClose, onSuccess }: PaymentModalProps) {
  const [method, setMethod] = useState<string>("upi");
  const [busy, setBusy] = useState(false);
  const completedRef = useRef(false);
  const releasedRef = useRef(false);

  const isRealRazorpay = Boolean(booking.razorpay_key_id);

  // Best-effort seat release (keepalive works even on tab close / page navigation)
  const releaseHoldKeepalive = useCallback(() => {
    if (completedRef.current || releasedRef.current) return;
    releasedRef.current = true;
    const token = getAccessToken();
    fetch(`/api/bookings/${booking.id}/cancel`, {
      method: "POST",
      credentials: "include",
      keepalive: true,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).catch(() => {});
  }, [booking.id]);

  const handleReleaseAndClose = useCallback(async () => {
    if (completedRef.current || releasedRef.current) {
      onClose();
      return;
    }
    releasedRef.current = true;
    try {
      await apiFetch(`/api/bookings/${booking.id}/cancel`, { method: "POST" });
      toast.info("Seat hold released so others can book.");
    } catch {
      // Ignore if already expired/cancelled
    }
    onClose();
  }, [booking.id, onClose]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleReleaseAndClose();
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
  }, [handleReleaseAndClose, releaseHoldKeepalive]);

  const completePayment = async () => {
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
          name: "Ahoum Sessions",
          description: booking.session_title,
          order_id: orderId,
          modal: {
            ondismiss: () => {
              handleReleaseAndClose();
            },
          },
          handler: async (resp: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              await apiFetch(`/api/bookings/${booking.id}/verify-payment`, {
                method: "POST",
                body: JSON.stringify(resp),
              });
              completedRef.current = true;
              toast.success("Payment verified! Your seat is confirmed.");
              onSuccess();
            } catch (err) {
              toast.error(err instanceof ApiError ? err.message : "Payment verification failed.");
            }
          },
          theme: { color: "#414B3A" },
        });
        rzp.open();
        setBusy(false);
        return;
      }

      // Clearly-labeled Local Dev Test Payment Simulator (only allowed when ALLOW_DEV_LOGIN=1)
      await apiFetch(`/api/bookings/${booking.id}/verify-payment`, {
        method: "POST",
        body: JSON.stringify({
          razorpay_order_id: orderId,
          razorpay_payment_id: `pay_dev_${method}_${Date.now()}`,
          razorpay_signature: "dev_simulated_signature",
        }),
      });
      completedRef.current = true;
      toast.success("Test payment completed! Your seat & meeting link are confirmed.");
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not complete payment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="animate-overlay fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="animate-enter w-full max-w-md overflow-hidden rounded-[20px] border border-linen bg-white shadow-lift">
        <div className="flex items-start justify-between border-b border-ivory bg-cream px-6 py-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-olive">
              {isRealRazorpay ? "Razorpay Checkout" : "Test Mode Payment"}
            </span>
            <h2 id="payment-modal-title" className="mt-0.5 font-serif text-2xl text-ink">
              Complete your booking
            </h2>
          </div>
          <button
            type="button"
            onClick={handleReleaseAndClose}
            aria-label="Cancel and release seat"
            className="flex h-11 w-11 items-center justify-center rounded-full text-stone-500 transition-smooth hover:bg-ivory hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="flex items-center justify-between rounded-[14px] border border-linen bg-ivory px-4 py-3">
            <div className="min-w-0">
              <div className="truncate font-serif text-xl text-ink">{booking.session_title}</div>
              <div className="text-xs text-stone-500">
                Seat held for 3 min · leaving releases it
              </div>
            </div>
            <div className="font-serif text-2xl font-semibold text-forest">
              {formatPrice(booking.price_paise)}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-stone-600">Select payment method</div>
            {METHODS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setMethod(id)}
                className={cn(
                  "flex min-h-[44px] w-full items-center gap-3 rounded-[14px] border px-4 py-2.5 text-left text-sm font-medium transition-smooth",
                  method === id
                    ? "border-forest bg-ivory text-forest"
                    : "border-linen bg-white text-stone-700 hover:border-olive"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {!isRealRazorpay && (
            <div className="rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
              <strong>Local Dev Mode:</strong> No Razorpay keys are set in <code>.env</code>. This
              simulates a verified payment to test the full booking confirmation, link unlock, and
              notification lifecycle.
            </div>
          )}

          <div className="flex items-center gap-2 text-xs text-stone-500">
            <ShieldCheck className="h-4 w-4 shrink-0 text-forest" />
            Secured by HMAC verification & server-side status check
          </div>

          <div className="space-y-2">
            <Button type="button" disabled={busy} onClick={completePayment} className="w-full" size="lg">
              {busy
                ? "Processing…"
                : isRealRazorpay
                  ? `Pay ${formatPrice(booking.price_paise)} with Razorpay`
                  : `Complete Test Payment (${formatPrice(booking.price_paise)})`}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={handleReleaseAndClose}
              className="w-full text-stone-500"
            >
              Back & release seat
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
