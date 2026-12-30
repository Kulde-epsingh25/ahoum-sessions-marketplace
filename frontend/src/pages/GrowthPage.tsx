import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  BookOpen,
  Calendar,
  Compass,
  Feather,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch, ApiError } from "../api/client";
import {
  formatLocalDateTime,
  type GrowthGoal,
  type GrowthTimelineEvent,
  type ReflectionItem,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { Button } from "../components/ui/button";
import { cn } from "../lib/utils";

type Tab = "timeline" | "reflections" | "goals";

export function GrowthPage() {
  const { user, loading: authLoading } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("timeline");
  const [goalTitle, setGoalTitle] = useState("");
  const [reflPrompt, setReflPrompt] = useState("");
  const [reflBody, setReflBody] = useState("");

  const { data: timeline } = useQuery({
    queryKey: ["growth-timeline", user?.id],
    queryFn: ({ signal }) => apiFetch<GrowthTimelineEvent[]>("/api/growth/timeline", { signal }),
    enabled: Boolean(user),
  });

  const { data: reflections } = useQuery({
    queryKey: ["growth-reflections", user?.id],
    queryFn: ({ signal }) => apiFetch<ReflectionItem[]>("/api/growth/reflections", { signal }),
    enabled: Boolean(user),
  });

  const { data: goals } = useQuery({
    queryKey: ["growth-goals", user?.id],
    queryFn: ({ signal }) => apiFetch<GrowthGoal[]>("/api/growth/goals", { signal }),
    enabled: Boolean(user),
  });

  const addGoal = useMutation({
    mutationFn: (title: string) =>
      apiFetch<GrowthGoal>("/api/growth/goals", {
        method: "POST",
        body: JSON.stringify({ title }),
      }),
    onSuccess: () => {
      setGoalTitle("");
      qc.invalidateQueries({ queryKey: ["growth-goals"] });
      toast.success("Goal saved.");
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not save goal."),
  });

  const toggleArchive = useMutation({
    mutationFn: (goal: GrowthGoal) =>
      apiFetch<GrowthGoal>(`/api/growth/goals/${goal.id}`, {
        method: "PATCH",
        body: JSON.stringify({ archived: !goal.archived }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["growth-goals"] }),
  });

  const deleteGoal = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/growth/goals/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["growth-goals"] });
      toast.success("Goal deleted.");
    },
  });

  const addReflection = useMutation({
    mutationFn: () =>
      apiFetch<ReflectionItem>("/api/growth/reflections", {
        method: "POST",
        body: JSON.stringify({ prompt: reflPrompt.trim(), body: reflBody.trim() }),
      }),
    onSuccess: () => {
      setReflPrompt("");
      setReflBody("");
      qc.invalidateQueries({ queryKey: ["growth-reflections"] });
      qc.invalidateQueries({ queryKey: ["growth-timeline"] });
      toast.success("Reflection saved privately.");
    },
    onError: (err) =>
      toast.error(err instanceof ApiError ? err.message : "Could not save reflection."),
  });

  const deleteReflection = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/growth/reflections/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["growth-reflections"] });
      qc.invalidateQueries({ queryKey: ["growth-timeline"] });
      toast.success("Reflection deleted.");
    },
  });

  if (authLoading) {
    return <div className="py-12 text-center text-sm text-stone-500">Loading…</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <EmptyState
          message="Sign in to keep your personal reflections, goals, and timeline in one private space."
          action={
            <Link to="/auth/done">
              <Button size="md">Sign in</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 pb-20 md:pb-8">
      <header className="space-y-2 border-b border-linen pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ivory px-3 py-1 text-xs font-semibold text-forest">
            <Feather className="h-3.5 w-3.5" aria-hidden="true" />
            My Growth
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-stone-500">
            <ShieldCheck className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
            Private by default · Never shared with practitioners
          </span>
        </div>
        <h1 className="font-serif text-4xl font-medium text-ink sm:text-5xl">
          Your personal timeline
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
          Continuity without pressure—no arbitrary scores or streak anxiety. Just your reflections,
          completed practices, and live sessions over time.
        </p>
      </header>

      {/* Tabs */}
      <div className="flex gap-2" role="tablist" aria-label="Growth sections">
        {(
          [
            { id: "timeline", label: "Timeline" },
            { id: "reflections", label: "Reflections" },
            { id: "goals", label: "Goals" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "min-h-[44px] rounded-full border px-5 text-sm font-medium transition-smooth",
              tab === t.id
                ? "border-forest bg-forest text-cream"
                : "border-linen bg-white text-stone-700 hover:border-olive"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TIMELINE */}
      {tab === "timeline" && (
        <section className="space-y-4">
          {!timeline || timeline.length === 0 ? (
            <EmptyState
              message="Your timeline begins with your first reflection, completed practice, or confirmed session."
              action={
                <Button variant="outline" onClick={() => setTab("reflections")}>
                  Write a reflection
                </Button>
              }
            />
          ) : (
            <ol className="space-y-3">
              {timeline.map((e) => {
                const Icon =
                  e.kind === "practice" ? Compass : e.kind === "session" ? Calendar : BookOpen;
                return (
                  <li
                    key={e.id}
                    className="flex items-start gap-4 rounded-[20px] border border-linen bg-white p-5 shadow-soft"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ivory text-forest">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="font-serif text-xl font-medium text-ink">{e.title}</h2>
                        <span className="text-xs text-stone-500">
                          {formatLocalDateTime(e.occurred_at)}
                        </span>
                      </div>
                      <p className="text-sm text-stone-600">{e.summary}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}

      {/* PRIVATE REFLECTIONS */}
      {tab === "reflections" && (
        <section className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!reflBody.trim()) return;
              addReflection.mutate();
            }}
            className="space-y-3 rounded-[20px] border border-linen bg-white p-6 shadow-soft"
          >
            <input
              type="text"
              value={reflPrompt}
              onChange={(e) => setReflPrompt(e.target.value)}
              placeholder="Optional topic or prompt…"
              aria-label="Reflection topic"
              className="min-h-[44px] w-full rounded-[14px] border border-linen bg-cream px-4 text-sm text-ink outline-none placeholder:text-stone-400 focus:border-forest"
            />
            <textarea
              rows={4}
              value={reflBody}
              onChange={(e) => setReflBody(e.target.value)}
              placeholder="Write privately for yourself…"
              aria-label="Reflection body"
              className="w-full rounded-[14px] border border-linen bg-cream px-4 py-3 text-sm text-ink outline-none placeholder:text-stone-400 focus:border-forest"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-stone-500">Stored privately in your account.</span>
              <Button
                type="submit"
                size="md"
                loading={addReflection.isPending}
                disabled={!reflBody.trim()}
              >
                Save reflection
              </Button>
            </div>
          </form>

          {(!reflections || reflections.length === 0) ? (
            <EmptyState message="You haven't saved any private reflections yet." />
          ) : (
            <div className="space-y-3">
              {reflections.map((r) => (
                <article
                  key={r.id}
                  className="space-y-2 rounded-[20px] border border-linen bg-white p-5 shadow-soft"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-xl font-medium text-ink">
                        {r.prompt || "Personal reflection"}
                      </h3>
                      <span className="text-xs text-stone-500">
                        {formatLocalDateTime(r.created_at)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteReflection.mutate(r.id)}
                      aria-label="Delete reflection"
                      className="flex h-10 w-10 items-center justify-center rounded-full text-stone-400 hover:bg-ivory hover:text-terracotta-600"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-stone-700">
                    {r.body}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* GOALS */}
      {tab === "goals" && (
        <section className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!goalTitle.trim()) return;
              addGoal.mutate(goalTitle.trim());
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder="Add an intention or goal…"
              aria-label="New goal"
              className="min-h-[44px] flex-1 rounded-full border border-linen bg-white px-4 text-sm text-ink outline-none placeholder:text-stone-400 focus:border-forest"
            />
            <Button
              type="submit"
              size="md"
              leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
              loading={addGoal.isPending}
              disabled={!goalTitle.trim()}
            >
              Add
            </Button>
          </form>

          {(!goals || goals.length === 0) ? (
            <EmptyState message="Add a quiet intention you want to return to over time." />
          ) : (
            <ul className="space-y-2.5">
              {goals.map((g) => (
                <li
                  key={g.id}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-[14px] border border-linen bg-white px-4 py-3",
                    g.archived && "opacity-60"
                  )}
                >
                  <span className={cn("text-sm font-medium text-ink", g.archived && "line-through")}>
                    {g.title}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleArchive.mutate(g)}
                      aria-label={g.archived ? "Restore goal" : "Archive goal"}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-stone-500 hover:bg-ivory hover:text-forest"
                    >
                      <Archive className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteGoal.mutate(g.id)}
                      aria-label="Delete goal"
                      className="flex h-9 w-9 items-center justify-center rounded-full text-stone-400 hover:bg-ivory hover:text-terracotta-600"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
