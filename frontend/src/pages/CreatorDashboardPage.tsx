import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Calendar, ImagePlus, IndianRupee, Layers, Users } from "lucide-react";
import { apiFetch, ApiError } from "../api/client";
import {
  formatLocalDateTime,
  formatPrice,
  type CreatorBookingRow,
  type SessionItem,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { Skeleton } from "../components/ui/skeleton";

const sessionSchema = z
  .object({
    title: z.string().trim().min(3, "Title must be at least 3 characters").max(160),
    description: z.string().trim().max(2000).optional(),
    session_format: z.enum(["remote", "in_person", "hybrid"]),
    starts_at: z.string().min(1, "Start time is required"),
    ends_at: z.string().min(1, "End time is required"),
    capacity: z.number().int().min(1, "At least 1 seat"),
    price_rupees: z.number().min(0, "Price cannot be negative"),
    meeting_link: z.string().url("Enter a valid URL").or(z.literal("")),
  })
  .refine(
    (data) => {
      if (!data.starts_at || !data.ends_at) return true;
      return new Date(data.ends_at).getTime() > new Date(data.starts_at).getTime();
    },
    { message: "End time must be after start time", path: ["ends_at"] }
  );
type SessionForm = z.infer<typeof sessionSchema>;

export function CreatorDashboardPage() {
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SessionForm>({
    resolver: zodResolver(sessionSchema),
    defaultValues: {
      title: "",
      description: "",
      session_format: "remote",
      starts_at: "",
      ends_at: "",
      capacity: 12,
      price_rupees: 0,
      meeting_link: "",
    },
  });

  const {
    data: sessions,
    isLoading: sessionsLoading,
    isError: sessionsError,
    refetch: refetchSessions,
  } = useQuery({
    queryKey: ["creator-sessions"],
    queryFn: ({ signal }) => apiFetch<SessionItem[]>("/api/creator/sessions", { signal }),
    enabled: Boolean(user && user.role === "creator"),
  });

  const {
    data: attendees,
    isLoading: attendeesLoading,
    isError: attendeesError,
  } = useQuery({
    queryKey: ["creator-bookings", selectedId],
    queryFn: ({ signal }) =>
      apiFetch<CreatorBookingRow[]>(`/api/creator/sessions/${selectedId}/bookings`, { signal }),
    enabled: Boolean(selectedId),
  });

  const kpis = useMemo(() => {
    const list = sessions || [];
    const published = list.filter((s) => s.status === "published").length;
    const bookedSeats = list.reduce((sum, s) => sum + s.seats_taken, 0);
    const estRevenue = list.reduce((sum, s) => sum + s.seats_taken * (s.price_paise / 100), 0);
    return { total: list.length, published, bookedSeats, estRevenue };
  }, [sessions]);

  const chartData = useMemo(
    () =>
      (sessions || []).slice(0, 6).map((s) => ({
        name: s.title.length > 14 ? `${s.title.slice(0, 14)}…` : s.title,
        booked: s.seats_taken,
        available: s.seats_available,
      })),
    [sessions]
  );

  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!user) return <Navigate to="/auth/done" replace />;
  if (user.role !== "creator") return <Navigate to="/dashboard" replace />;

  const onCreateDraft = async (values: SessionForm) => {
    try {
      await apiFetch("/api/creator/sessions", {
        method: "POST",
        body: JSON.stringify({
          title: values.title,
          description: values.description || "",
          session_format: values.session_format,
          starts_at: new Date(values.starts_at).toISOString(),
          ends_at: new Date(values.ends_at).toISOString(),
          capacity: values.capacity,
          price_paise: Math.round(values.price_rupees * 100),
          meeting_link: values.meeting_link,
        }),
      });
      reset();
      qc.invalidateQueries({ queryKey: ["creator-sessions"] });
      toast.success("Draft session created.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not create draft.");
    }
  };

  const handleLifecycle = async (id: string, action: "publish" | "cancel") => {
    try {
      await apiFetch(`/api/creator/sessions/${id}/${action}`, { method: "POST" });
      qc.invalidateQueries({ queryKey: ["creator-sessions"] });
      qc.invalidateQueries({ queryKey: ["sessions"] });
      toast.success(action === "publish" ? "Session published!" : "Session cancelled.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : `Could not ${action} session.`);
    }
  };

  const handleCoverUpload = async (id: string, file: File | undefined) => {
    if (!file) return;
    const form = new FormData();
    form.append("image", file);
    try {
      await apiFetch(`/api/creator/sessions/${id}/image`, {
        method: "POST",
        body: form,
      });
      qc.invalidateQueries({ queryKey: ["creator-sessions"] });
      qc.invalidateQueries({ queryKey: ["sessions"] });
      toast.success("Session cover uploaded!");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not upload cover image.");
    }
  };

  return (
    <div className="space-y-7">
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-olive">
          Creator Studio
        </span>
        <h1 className="mt-1 font-serif text-4xl font-medium text-ink">
          Your practice, thoughtfully shared.
        </h1>
        <p className="mt-1 text-sm text-stone-500">
          Host, publish, and track your live wellness sessions.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Total Sessions", value: kpis.total, icon: Layers },
          { label: "Published", value: kpis.published, icon: Calendar },
          { label: "Seats Held/Booked", value: kpis.bookedSeats, icon: Users },
          { label: "Projected Value*", value: `₹${kpis.estRevenue.toFixed(0)}`, icon: IndianRupee },
        ].map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="rounded-2xl border border-sand-200 bg-white p-5 shadow-soft"
          >
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>{label}</span>
              <Icon className="h-4 w-4 text-sage-600" />
            </div>
            <div className="mt-2 font-serif text-2xl text-charcoal">{value}</div>
          </div>
        ))}
      </div>

      <p className="-mt-4 text-[11px] text-stone-500">
        *Projected value reflects <code>seats_taken × price</code> across held and confirmed bookings,
        not settled payouts.
      </p>

      {/* Seat Occupancy Chart */}
      {chartData.length > 0 && (
        <div className="rounded-2xl border border-sand-200 bg-white p-5 shadow-soft">
          <h2 className="mb-3 font-serif text-lg text-charcoal">Seat Occupancy Overview</h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DCCD" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#57534E" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#57534E" }} />
                <Tooltip />
                <Bar dataKey="booked" name="Booked" stackId="a" fill="#476A56" radius={[0, 0, 4, 4]} />
                <Bar dataKey="available" name="Available" stackId="a" fill="#DCE7DF" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        {/* Sessions List */}
        <section className="space-y-3.5 lg:col-span-7">
          <h2 className="font-serif text-xl text-charcoal">Your Sessions</h2>

          {sessionsLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : sessionsError ? (
            <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <span>Could not load your sessions.</span>
              <Button variant="danger" size="sm" onClick={() => refetchSessions()}>
                Retry
              </Button>
            </div>
          ) : !sessions?.length ? (
            <div className="rounded-2xl border border-sand-200 bg-white p-8 text-center text-sm text-stone-500">
              No sessions yet. Create your first draft using the form.
            </div>
          ) : (
            sessions.map((s) => (
              <div key={s.id} className="rounded-2xl border border-sand-200 bg-white p-5 shadow-soft">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-serif text-lg text-charcoal">{s.title}</div>
                    <div className="mt-0.5 text-xs text-stone-500">
                      {formatLocalDateTime(s.starts_at)} · {formatPrice(s.price_paise)} ·{" "}
                      {s.seats_taken}/{s.capacity} booked
                    </div>
                  </div>
                  <StatusBadge status={s.status} />
                </div>

                <div className="mt-3.5 flex flex-wrap gap-3 border-t border-sand-100 pt-3 text-xs font-medium">
                  {s.status === "draft" && (
                    <button
                      onClick={() => handleLifecycle(s.id, "publish")}
                      className="text-emerald-700 hover:underline"
                    >
                      Publish
                    </button>
                  )}
                  {s.status !== "cancelled" && (
                    <button
                      onClick={() => handleLifecycle(s.id, "cancel")}
                      className="text-rose-700 hover:underline"
                    >
                      Cancel session
                    </button>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-1 text-olive hover:underline">
                    <ImagePlus className="h-3.5 w-3.5" />
                    {s.image_url ? "Change cover" : "Upload cover"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        handleCoverUpload(s.id, e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <button
                    onClick={() => setSelectedId(s.id === selectedId ? null : s.id)}
                    className="text-sage-700 hover:underline"
                  >
                    {selectedId === s.id ? "Hide attendees" : "View attendees"}
                  </button>
                </div>

                {selectedId === s.id && (
                  <div className="mt-3 rounded-xl bg-sand-50 p-3.5 text-xs">
                    {attendeesLoading ? (
                      <span className="text-stone-500">Loading attendees…</span>
                    ) : attendeesError ? (
                      <span className="text-rose-700">Could not load attendees.</span>
                    ) : !attendees?.length ? (
                      <span className="text-stone-500">No bookings yet.</span>
                    ) : (
                      <ul className="space-y-2">
                        {attendees.map((a) => (
                          <li key={a.id} className="flex items-center justify-between">
                            <span>
                              <strong>{a.user_name || a.user_email}</strong> · {a.user_email}
                            </span>
                            <StatusBadge status={a.status} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </section>

        {/* Create Draft Form (React Hook Form + Zod) */}
        <aside className="lg:col-span-5">
          <form
            onSubmit={handleSubmit(onCreateDraft)}
            className="space-y-3.5 rounded-2xl border border-sand-200 bg-white p-6 shadow-soft"
          >
            <h2 className="font-serif text-xl text-charcoal">Create Draft Session</h2>
            <div>
              <label htmlFor="session-title" className="mb-1 block text-xs font-medium text-stone-600">
                Title
              </label>
              <input
                id="session-title"
                {...register("title")}
                placeholder="Evening Candlelight Yoga"
                className="w-full rounded-xl border border-sand-300 px-3.5 py-2 text-sm outline-none focus:border-sage-600"
              />
              {errors.title && <p className="mt-1 text-xs text-rose-600">{errors.title.message}</p>}
            </div>

            <div>
              <label htmlFor="session-desc" className="mb-1 block text-xs font-medium text-stone-600">
                Description
              </label>
              <textarea
                id="session-desc"
                rows={3}
                {...register("description")}
                placeholder="Share what guests can expect…"
                className="w-full rounded-xl border border-sand-300 px-3.5 py-2 text-sm outline-none focus:border-sage-600"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="session-start" className="mb-1 block text-xs font-medium text-stone-600">
                  Starts (local)
                </label>
                <input
                  id="session-start"
                  type="datetime-local"
                  {...register("starts_at")}
                  className="w-full rounded-xl border border-sand-300 px-2.5 py-2 text-xs outline-none focus:border-sage-600"
                />
                {errors.starts_at && (
                  <p className="mt-1 text-xs text-rose-600">{errors.starts_at.message}</p>
                )}
              </div>
              <div>
                <label htmlFor="session-end" className="mb-1 block text-xs font-medium text-stone-600">
                  Ends (local)
                </label>
                <input
                  id="session-end"
                  type="datetime-local"
                  {...register("ends_at")}
                  className="w-full rounded-xl border border-sand-300 px-2.5 py-2 text-xs outline-none focus:border-sage-600"
                />
                {errors.ends_at && (
                  <p className="mt-1 text-xs text-rose-600">{errors.ends_at.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="session-cap" className="mb-1 block text-xs font-medium text-stone-600">
                  Capacity
                </label>
                <input
                  id="session-cap"
                  type="number"
                  min={1}
                  {...register("capacity", { valueAsNumber: true })}
                  className="w-full rounded-xl border border-sand-300 px-3 py-2 text-xs outline-none focus:border-sage-600"
                />
                {errors.capacity && (
                  <p className="mt-1 text-xs text-rose-600">{errors.capacity.message}</p>
                )}
              </div>
              <div>
                <label htmlFor="session-price" className="mb-1 block text-xs font-medium text-stone-600">
                  Price (₹, 0 = Free)
                </label>
                <input
                  id="session-price"
                  type="number"
                  min={0}
                  {...register("price_rupees", { valueAsNumber: true })}
                  className="w-full rounded-xl border border-sand-300 px-3 py-2 text-xs outline-none focus:border-sage-600"
                />
                {errors.price_rupees && (
                  <p className="mt-1 text-xs text-rose-600">{errors.price_rupees.message}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="session-format" className="mb-1 block text-xs font-medium text-stone-600">
                Format
              </label>
              <select
                id="session-format"
                {...register("session_format")}
                className="w-full rounded-xl border border-sand-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-sage-600"
              >
                <option value="remote">Remote (online)</option>
                <option value="in_person">In Person</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>

            <div>
              <label htmlFor="session-link" className="mb-1 block text-xs font-medium text-stone-600">
                Private meeting link
              </label>
              <input
                id="session-link"
                type="url"
                {...register("meeting_link")}
                className="w-full rounded-xl border border-sand-300 px-3.5 py-2 text-sm outline-none focus:border-sage-600"
              />
              {errors.meeting_link && (
                <p className="mt-1 text-xs text-rose-600">{errors.meeting_link.message}</p>
              )}
            </div>

            <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
              {isSubmitting ? "Saving…" : "Save Draft"}
            </Button>
          </form>
        </aside>
      </div>
    </div>
  );
}
