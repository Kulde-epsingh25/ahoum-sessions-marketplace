import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  CheckCircle2,
  Clock,
  Compass,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch, ApiError } from "../api/client";
import type { PracticeItem } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { ErrorState } from "../components/ErrorState";
import { Button } from "../components/ui/button";
import { Skeleton } from "../components/ui/skeleton";
import { cn } from "../lib/utils";

interface Phase {
  label: string;
  seconds: number;
  scale: number;
}

function BreathingTimer({
  config,
  onComplete,
}: {
  config: PracticeItem["config"];
  onComplete?: () => void;
}) {
  const phases = useMemo<Phase[]>(() => {
    const list: Phase[] = [];
    if (config.inhale) list.push({ label: "Inhale", seconds: config.inhale, scale: 1.18 });
    if (config.hold) list.push({ label: "Hold", seconds: config.hold, scale: 1.18 });
    if (config.exhale) list.push({ label: "Exhale", seconds: config.exhale, scale: 0.92 });
    if (config.hold_out) list.push({ label: "Rest", seconds: config.hold_out, scale: 0.92 });
    return list.length > 0 ? list : [{ label: "Inhale", seconds: 4, scale: 1.18 }];
  }, [config]);

  const totalCycles = config.cycles || 4;
  const [running, setRunning] = useState(false);
  const [cycle, setCycle] = useState(1);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secLeft, setSecLeft] = useState(phases[0].seconds);
  const [finished, setFinished] = useState(false);

  const currentPhase = phases[phaseIdx];

  useEffect(() => {
    if (!running || finished) return;
    const id = window.setInterval(() => {
      setSecLeft((prev) => {
        if (prev > 1) return prev - 1;
        const nextPhaseIdx = phaseIdx + 1;
        if (nextPhaseIdx < phases.length) {
          setPhaseIdx(nextPhaseIdx);
          return phases[nextPhaseIdx].seconds;
        }
        if (cycle < totalCycles) {
          setCycle((c) => c + 1);
          setPhaseIdx(0);
          return phases[0].seconds;
        }
        setRunning(false);
        setFinished(true);
        onComplete?.();
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, finished, phaseIdx, phases, cycle, totalCycles, onComplete]);

  const reset = () => {
    setRunning(false);
    setFinished(false);
    setCycle(1);
    setPhaseIdx(0);
    setSecLeft(phases[0].seconds);
  };

  return (
    <div className="flex flex-col items-center gap-6 rounded-[20px] border border-linen bg-ivory p-8 text-center">
      <div className="text-xs font-medium uppercase tracking-[0.16em] text-olive">
        {finished ? "Complete" : `Cycle ${cycle} of ${totalCycles}`}
      </div>

      <div className="relative flex h-44 w-44 items-center justify-center">
        <div
          className="absolute inset-0 rounded-full border-2 border-olive/30 bg-mist/30"
          style={{
            transform: `scale(${running ? currentPhase.scale : 1})`,
            transition: running ? `transform ${currentPhase.seconds}s cubic-bezier(0.22, 1, 0.36, 1)` : "transform 300ms ease",
          }}
          aria-hidden="true"
        />
        <div className="relative flex h-28 w-28 flex-col items-center justify-center rounded-full border border-linen bg-white shadow-soft">
          <span className="font-serif text-xl font-medium text-ink">
            {finished ? "Done" : currentPhase.label}
          </span>
          <span className="mt-0.5 text-lg font-semibold tabular-nums text-forest">
            {finished ? "—" : `${secLeft}s`}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button
          type="button"
          size="md"
          leftIcon={running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          onClick={() => {
            if (finished) reset();
            setRunning((r) => !r);
          }}
        >
          {running ? "Pause" : finished ? "Restart" : "Start"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="md"
          leftIcon={<RotateCcw className="h-4 w-4" />}
          onClick={reset}
        >
          Reset
        </Button>
      </div>
    </div>
  );
}

export function PracticeDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Record<number, string>>({});

  const { data: practice, isLoading, isError, refetch } = useQuery({
    queryKey: ["practice", slug, user?.id ?? "anon"],
    queryFn: ({ signal }) => apiFetch<PracticeItem>(`/api/practices/${slug}`, { signal }),
    enabled: Boolean(slug),
  });

  const saveMutation = useMutation({
    mutationFn: () => apiFetch<PracticeItem>(`/api/practices/${slug}/save`, { method: "POST" }),
    onSuccess: (updated) => {
      qc.setQueryData(["practice", slug, user?.id ?? "anon"], updated);
      qc.invalidateQueries({ queryKey: ["practices"] });
      toast.success(updated.user_saved ? "Saved to your practices." : "Removed from saved.");
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Could not save practice.");
    },
  });

  const completeMutation = useMutation({
    mutationFn: () =>
      apiFetch<PracticeItem>(`/api/practices/${slug}/complete`, { method: "POST" }),
    onSuccess: (updated) => {
      qc.setQueryData(["practice", slug, user?.id ?? "anon"], updated);
      qc.invalidateQueries({ queryKey: ["practices"] });
      toast.success("Practice marked complete.");
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Could not mark complete.");
    },
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-56 w-full rounded-[20px]" />
      </div>
    );
  }

  if (isError || !practice) {
    return (
      <div className="space-y-4">
        <ErrorState
          message="We couldn't find that practice."
          onRetry={() => refetch()}
        />
        <Link to="/practices" className="inline-block">
          <Button variant="outline" size="sm">
            Back to Guided Practices
          </Button>
        </Link>
      </div>
    );
  }

  const prompts = practice.config?.prompts || [];
  const isBreathworkTimer =
    practice.format === "interactive" && practice.modality === "breathwork";

  return (
    <div className="mx-auto max-w-3xl space-y-8 pb-20 md:pb-8">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-stone-500">
        <Link to="/practices" className="hover:text-forest">
          Guided Practices
        </Link>
        <span aria-hidden="true">/</span>
        <span className="truncate text-ink">{practice.title}</span>
      </nav>

      <header className="space-y-3 border-b border-linen pb-6">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ivory px-3 py-1 font-semibold text-olive">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Self-guided · {practice.format === "interactive" ? "Interactive" : "Text guide"}
          </span>
          <span className="inline-flex items-center gap-1 text-stone-600">
            <Clock className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
            {practice.duration_minutes} min
          </span>
          <span className="capitalize text-stone-600">{practice.level}</span>
        </div>

        <h1 className="font-serif text-4xl font-medium text-ink sm:text-5xl">
          {practice.title}
        </h1>
        <p className="text-sm leading-relaxed text-stone-700 sm:text-base">
          {practice.description}
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button
            type="button"
            variant="outline"
            size="md"
            leftIcon={
              <Bookmark
                className={cn("h-4 w-4", practice.user_saved && "fill-current")}
                aria-hidden="true"
              />
            }
            loading={saveMutation.isPending}
            onClick={() => (user ? saveMutation.mutate() : navigate("/auth/done"))}
          >
            {practice.user_saved ? "Saved" : "Save practice"}
          </Button>
          <Button
            type="button"
            size="md"
            leftIcon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
            loading={completeMutation.isPending}
            onClick={() => (user ? completeMutation.mutate() : navigate("/auth/done"))}
          >
            {practice.user_completed_count > 0
              ? `Mark complete (${practice.user_completed_count}×)`
              : "Mark complete"}
          </Button>
        </div>
      </header>

      {/* Interactive Breathing Timer */}
      {isBreathworkTimer && (
        <BreathingTimer
          config={practice.config}
          onComplete={() => {
            if (user) completeMutation.mutate();
          }}
        />
      )}

      {/* Reflection / Journaling Prompts (local-only scratchpad) */}
      {prompts.length > 0 && (
        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-serif text-2xl font-medium text-ink">Reflection prompts</h2>
            <p className="text-xs text-stone-500">
              Notes typed here stay privately in your browser tab and are not sent to the server.
            </p>
          </div>
          <div className="space-y-4">
            {prompts.map((prompt, idx) => (
              <div
                key={prompt}
                className="space-y-2 rounded-[20px] border border-linen bg-white p-5 shadow-soft"
              >
                <label
                  htmlFor={`prompt-${idx}`}
                  className="block font-serif text-xl font-medium text-ink"
                >
                  {idx + 1}. {prompt}
                </label>
                <textarea
                  id={`prompt-${idx}`}
                  rows={3}
                  value={notes[idx] || ""}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [idx]: e.target.value }))}
                  placeholder="Write freely…"
                  className="w-full rounded-[14px] border border-linen bg-cream px-4 py-3 text-sm text-ink outline-none placeholder:text-stone-400 focus:border-forest"
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Instructions */}
      {practice.instructions.length > 0 && (
        <section className="space-y-3 rounded-[20px] border border-linen bg-white p-6 shadow-soft">
          <h2 className="font-serif text-2xl font-medium text-ink">How to practice</h2>
          <ol className="space-y-2.5 text-sm leading-relaxed text-stone-700">
            {practice.instructions.map((step, idx) => (
              <li key={step} className="flex items-start gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ivory text-xs font-semibold text-forest">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
