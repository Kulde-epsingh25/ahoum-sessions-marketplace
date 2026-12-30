import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Calendar, Camera, Download, ExternalLink, Sparkles } from "lucide-react";
import { apiFetch, ApiError, getAccessToken } from "../api/client";
import { formatLocalDateTime, formatPrice, type BookingItem, type UserProfile } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { HoldCountdown } from "../components/HoldCountdown";
import { PaymentModal } from "../components/PaymentModal";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { ConfirmDialog } from "../components/ui/Dialog";
import { Skeleton } from "../components/ui/skeleton";
import { cn, getInitials } from "../lib/utils";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
});
type ProfileForm = z.infer<typeof profileSchema>;

export function UserDashboardPage() {
  const { user, loading, setSession, refreshProfile } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"active" | "past">("active");
  const [payingBooking, setPayingBooking] = useState<BookingItem | null>(null);
  const [cancelTarget, setCancelTarget] = useState<BookingItem | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user?.name || "" },
  });

  useEffect(() => {
    if (user) reset({ name: user.name || "" });
  }, [user, reset]);

  const { data: bookings, isLoading, isError, refetch } = useQuery({
    queryKey: ["bookings", tab],
    queryFn: ({ signal }) => apiFetch<BookingItem[]>(`/api/bookings?when=${tab}`, { signal }),
    enabled: Boolean(user),
  });

  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!user) return <Navigate to="/auth/done" replace />;

  const onSaveProfile = async (values: ProfileForm) => {
    try {
      await apiFetch<UserProfile>("/api/me", {
        method: "PATCH",
        body: JSON.stringify(values),
      });
      await refreshProfile();
      toast.success("Profile updated.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update profile.");
    }
  };

  const onUploadAvatar = async (file: File | undefined) => {
    if (!file) return;
    const form = new FormData();
    form.append("avatar", file);
    try {
      await apiFetch<UserProfile>("/api/me/avatar", {
        method: "POST",
        body: form,
      });
      await refreshProfile();
      toast.success("Avatar updated!");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not upload avatar.");
    }
  };

  const becomeCreator = async () => {
    try {
      const res = await apiFetch<{ access: string; user: UserProfile }>("/api/me/become-creator", {
        method: "POST",
      });
      setSession(res.access, res.user);
      toast.success("Creator Studio enabled!");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Role update failed.");
    }
  };

  const getCancelConsequence = (b: BookingItem): string => {
    if (b.status === "held" || b.price_paise <= 0) {
      return "Your seat will be released immediately. No payment will be charged.";
    }
    const cutoffMs =
      new Date(b.starts_at_booked).getTime() - b.cutoff_hours * 60 * 60 * 1000;
    if (b.schedule_changed || Date.now() <= cutoffMs) {
      return `You will get a full refund of ${formatPrice(b.price_paise)}.`;
    }
    return "No refund: the cancellation cutoff has passed.";
  };

  const confirmCancelBooking = async () => {
    if (!cancelTarget) return;
    setCancelBusy(true);
    try {
      await apiFetch(`/api/bookings/${cancelTarget.id}/cancel`, { method: "POST" });
      qc.invalidateQueries({ queryKey: ["bookings"] });
      toast.success("Booking cancelled.");
      setCancelTarget(null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Cancellation failed.");
    } finally {
      setCancelBusy(false);
    }
  };

  const downloadIcs = async (bookingId: string) => {
    const token = getAccessToken();
    const res = await fetch(`/api/bookings/${bookingId}/calendar.ics`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "include",
    });
    if (!res.ok) {
      toast.error("Could not download calendar invite.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ahoum-session-${bookingId.slice(0, 8)}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-olive">
          Personal Sanctuary
        </span>
        <h1 className="mt-1 font-serif text-4xl font-medium text-ink">Your mindful space.</h1>
        <p className="mt-1 text-sm text-stone-500">
          Your upcoming bookings, meeting links, calendar invites, and profile.
        </p>
      </div>

      {/* Truthful Tab Summary (no placeholder dashes) */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center rounded-full border border-linen bg-white px-4 py-1.5 text-xs font-medium text-ink shadow-sm">
          {tab === "active" ? "Active bookings" : "Past bookings"}:{" "}
          <strong className="ml-1.5 text-forest">{bookings?.length ?? 0}</strong>
        </span>
        <span className="inline-flex items-center rounded-full border border-linen bg-ivory px-4 py-1.5 text-xs font-medium capitalize text-olive">
          Account role: {user.role}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl text-charcoal">Bookings</h2>
            <div className="flex rounded-full bg-sand-100 p-1 text-xs font-medium">
              {(["active", "past"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={cn(
                    "rounded-full px-4 py-1.5 capitalize transition-smooth",
                    tab === t ? "bg-white text-sage-800 shadow-sm" : "text-stone-600"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : isError ? (
            <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <span>Could not load your bookings.</span>
              <Button variant="danger" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : !bookings?.length ? (
            <div className="rounded-2xl border border-sand-200 bg-white p-10 text-center shadow-soft">
              <p className="font-serif text-xl italic text-ink">
                Your next moment of stillness is waiting.
              </p>
              <p className="mt-1 text-xs text-stone-500">No {tab} bookings yet.</p>
              <Link to="/" className="mt-3 inline-block">
                <Button variant="outline" size="sm">
                  Explore sessions
                </Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-3.5">
              {bookings.map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl border border-sand-200 bg-white p-5 shadow-soft transition-smooth hover:border-sage-200"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Link
                        to={`/sessions/${b.session_id}`}
                        className="font-serif text-lg text-charcoal hover:text-sage-700"
                      >
                        {b.session_title}
                      </Link>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-stone-500">
                        <Calendar className="h-3.5 w-3.5 text-sage-600" />
                        {formatLocalDateTime(b.session_starts_at)} · {formatPrice(b.price_paise)}
                      </div>
                    </div>
                    <StatusBadge status={b.status} />
                  </div>

                  {b.status === "held" && b.hold_expires_at && (
                    <div className="mt-2.5">
                      <HoldCountdown expiresAt={b.hold_expires_at} />
                    </div>
                  )}

                  {b.schedule_changed && (
                    <p className="mt-3 rounded-xl bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                      The host rescheduled this session. You may cancel for a full refund.
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-sand-100 pt-3 text-xs">
                    {b.status === "held" && b.price_paise > 0 && (
                      <button
                        onClick={() => setPayingBooking(b)}
                        className="inline-flex items-center gap-1 rounded-full bg-forest px-3.5 py-1.5 font-semibold text-cream hover:bg-sage-700"
                      >
                        Complete payment ({formatPrice(b.price_paise)})
                      </button>
                    )}
                    {b.meeting_link && (
                      <a
                        href={b.meeting_link}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-sage-600 px-3.5 py-1.5 font-semibold text-white hover:bg-sage-700"
                      >
                        Join session <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {b.status === "confirmed" && (
                      <button
                        onClick={() => downloadIcs(b.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-sand-300 bg-white px-3 py-1.5 font-medium text-stone-700 hover:bg-sand-50"
                      >
                        <Download className="h-3 w-3" />
                        Calendar (.ics)
                      </button>
                    )}
                    {(b.status === "held" || b.status === "confirmed") && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(b)}
                        className="ml-auto min-h-[44px] px-2 text-xs font-medium text-terracotta-600 hover:underline"
                      >
                        Cancel booking
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Profile Sidebar */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-sand-200 bg-white p-6 shadow-soft">
            <div className="flex items-center gap-3.5">
              <label
                title="Upload profile photo"
                className="group relative flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-forest text-sm font-semibold text-cream shadow-sm"
              >
                {user.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={user.name || user.email}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  getInitials(user.name || user.email)
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                  <Camera className="h-4 w-4 text-white" />
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    onUploadAvatar(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              <div className="min-w-0">
                <div className="truncate font-serif text-lg text-ink">
                  {user.name || "Member"}
                </div>
                <div className="truncate text-xs text-stone-500">{user.email}</div>
                <div className="mt-0.5 text-[10px] text-olive">Click photo to upload avatar</div>
              </div>
            </div>

            <form onSubmit={handleSubmit(onSaveProfile)} className="mt-5 space-y-3">
              <div>
                <label htmlFor="profile-name" className="mb-1 block text-xs font-medium text-stone-600">
                  Display name
                </label>
                <input
                  id="profile-name"
                  {...register("name")}
                  className="w-full rounded-xl border border-sand-300 px-3.5 py-2 text-sm outline-none focus:border-sage-600"
                />
                {errors.name && (
                  <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>
                )}
              </div>
              <Button type="submit" disabled={isSubmitting} className="w-full" size="sm">
                {isSubmitting ? "Saving…" : "Save profile"}
              </Button>
            </form>

            {user.role !== "creator" && (
              <div className="mt-5 border-t border-sand-100 pt-5">
                <div className="flex items-center gap-2 text-xs font-semibold text-sage-800">
                  <Sparkles className="h-3.5 w-3.5" />
                  Share your practice
                </div>
                <p className="mt-1 text-xs text-stone-500">
                  Upgrade your account to host and manage live sessions.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3 w-full"
                  onClick={becomeCreator}
                >
                  Become a Creator
                </Button>
              </div>
            )}
          </div>
        </aside>
      </div>

      {payingBooking && (
        <PaymentModal
          booking={payingBooking}
          onClose={() => setPayingBooking(null)}
          onSuccess={() => {
            setPayingBooking(null);
            qc.invalidateQueries({ queryKey: ["bookings"] });
            qc.invalidateQueries({ queryKey: ["notifications"] });
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={confirmCancelBooking}
        title={cancelTarget ? `Cancel "${cancelTarget.session_title}"?` : "Cancel booking?"}
        consequence={cancelTarget ? getCancelConsequence(cancelTarget) : ""}
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        danger
        loading={cancelBusy}
      />
    </div>
  );
}
