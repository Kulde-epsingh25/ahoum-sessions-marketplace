import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch, ApiError } from "../api/client";
import type {
  ConversationDetail,
  ConversationMessage,
  ConversationSummary,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { EmptyState } from "../components/EmptyState";
import { Button } from "../components/ui/button";
import { cn } from "../lib/utils";

const STARTERS = [
  "I've been feeling distracted lately.",
  "Help me reflect on a recurring pattern.",
  "I feel stressed and want a short breathing reset.",
  "Help me organize my thoughts for tomorrow.",
];

export function CompanionPage() {
  const { user, loading: authLoading } = useAuth();
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const { data: conversations } = useQuery({
    queryKey: ["companion-conversations", user?.id],
    queryFn: ({ signal }) =>
      apiFetch<ConversationSummary[]>("/api/companion/conversations", { signal }),
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (!activeId && conversations && conversations.length > 0) {
      setActiveId(conversations[0].id);
    }
  }, [activeId, conversations]);

  const { data: detail, isFetching: detailFetching } = useQuery({
    queryKey: ["companion-conversation", activeId],
    queryFn: ({ signal }) =>
      apiFetch<ConversationDetail>(`/api/companion/conversations/${activeId}`, { signal }),
    enabled: Boolean(user && activeId),
  });

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [detail?.messages?.length]);

  const createConv = useMutation({
    mutationFn: () =>
      apiFetch<ConversationDetail>("/api/companion/conversations", {
        method: "POST",
        body: JSON.stringify({}),
      }),
    onSuccess: (conv) => {
      qc.invalidateQueries({ queryKey: ["companion-conversations"] });
      setActiveId(conv.id);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Could not start conversation.");
    },
  });

  const deleteConv = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/companion/conversations/${id}`, { method: "DELETE" }),
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: ["companion-conversations"] });
      if (activeId === id) setActiveId(null);
      toast.success("Conversation deleted.");
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Could not delete conversation.");
    },
  });

  const sendMessage = useMutation({
    mutationFn: async (text: string) => {
      let convId = activeId;
      if (!convId) {
        const created = await apiFetch<ConversationDetail>("/api/companion/conversations", {
          method: "POST",
          body: JSON.stringify({}),
        });
        convId = created.id;
        setActiveId(convId);
      }
      return apiFetch<{
        conversation_id: string;
        conversation_title: string;
        user_message: ConversationMessage;
        assistant_message: ConversationMessage;
      }>(`/api/companion/conversations/${convId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: text }),
      });
    },
    onSuccess: (res) => {
      setDraft("");
      qc.invalidateQueries({ queryKey: ["companion-conversations"] });
      qc.invalidateQueries({ queryKey: ["companion-conversation", res.conversation_id] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Could not send message.");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sendMessage.isPending) return;
    sendMessage.mutate(text);
  };

  if (authLoading) {
    return <div className="py-12 text-center text-sm text-stone-500">Loading…</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <EmptyState
          message="Sign in to start a private AI-powered reflection conversation."
          action={
            <Link to="/auth/done">
              <Button size="md">Sign in</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const messages = detail?.messages || [];

  return (
    <div className="space-y-5 pb-20 md:pb-8">
      {/* Explicit AI identity header */}
      <header className="flex flex-col justify-between gap-3 border-b border-linen pb-5 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ivory px-3 py-1 text-xs font-semibold text-forest">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              AI-powered
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-stone-500">
              <ShieldCheck className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
              Private to your account · Preview mode
            </span>
          </div>
          <h1 className="font-serif text-4xl font-medium text-ink">AI Companion</h1>
          <p className="max-w-2xl text-xs leading-relaxed text-stone-600 sm:text-sm">
            A reflective space powered by AI—never a human practitioner, therapist, or medical
            service. Looking for live human guidance?{" "}
            <Link to="/practitioners" className="font-semibold text-forest underline">
              Meet practitioners
            </Link>
            .
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="md"
          leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          loading={createConv.isPending}
          onClick={() => createConv.mutate()}
        >
          New reflection
        </Button>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Conversation History Sidebar */}
        <aside className="space-y-2 lg:col-span-3">
          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-stone-500">
            History
          </div>
          {!conversations || conversations.length === 0 ? (
            <p className="rounded-[14px] border border-linen bg-ivory p-4 text-xs text-stone-600">
              Your reflections will appear here. You can delete any conversation anytime.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {conversations.map((c) => {
                const active = c.id === activeId;
                return (
                  <li key={c.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setActiveId(c.id)}
                      className={cn(
                        "min-h-[44px] flex-1 truncate rounded-[14px] border px-3.5 text-left text-xs font-medium transition-smooth",
                        active
                          ? "border-forest bg-white text-forest shadow-soft"
                          : "border-transparent bg-ivory/70 text-stone-700 hover:border-linen hover:bg-white"
                      )}
                    >
                      {c.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteConv.mutate(c.id)}
                      aria-label={`Delete ${c.title}`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-stone-400 transition-smooth hover:bg-ivory hover:text-terracotta-600"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Main Chat Area */}
        <section className="flex min-h-[460px] flex-col justify-between overflow-hidden rounded-[20px] border border-linen bg-white shadow-soft lg:col-span-9">
          <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
            {messages.length === 0 && !detailFetching ? (
              <div className="flex h-full flex-col items-center justify-center space-y-5 py-8 text-center">
                <div className="space-y-1.5">
                  <h2 className="font-serif text-3xl font-medium text-ink">
                    What would you like to make sense of today?
                  </h2>
                  <p className="text-xs text-stone-500 sm:text-sm">
                    Responses currently run in honest local preview mode until an LLM provider key
                    is configured on the server.
                  </p>
                </div>
                <div className="flex max-w-xl flex-wrap justify-center gap-2">
                  {STARTERS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => sendMessage.mutate(starter)}
                      className="min-h-[44px] rounded-full border border-linen bg-ivory px-4 text-xs font-medium text-ink transition-smooth hover:border-olive hover:bg-white"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => {
                const isUser = m.role === "user";
                return (
                  <div
                    key={m.id}
                    className={cn("flex", isUser ? "justify-end" : "justify-start")}
                  >
                    <div
                      className={cn(
                        "max-w-[85%] space-y-2 rounded-[20px] px-4 py-3 text-sm leading-relaxed",
                        isUser
                          ? "bg-forest text-cream"
                          : m.safety_flagged
                            ? "border border-terracotta-500/40 bg-terracotta-50 text-ink"
                            : "border border-linen bg-ivory text-ink"
                      )}
                    >
                      {!isUser && (
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          {m.safety_flagged ? (
                            <>
                              <AlertTriangle
                                className="h-3.5 w-3.5 text-terracotta-600"
                                aria-hidden="true"
                              />
                              <span className="text-terracotta-600">Support resources</span>
                            </>
                          ) : (
                            <span className="text-olive">
                              {m.provider === "dev_preview"
                                ? "AI Companion · Preview response"
                                : "AI Companion"}
                            </span>
                          )}
                        </div>
                      )}
                      <p className="whitespace-pre-line">{m.content}</p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-ivory bg-cream p-3 sm:p-4"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write what is on your mind…"
              aria-label="Message to AI Companion"
              disabled={sendMessage.isPending}
              className="min-h-[44px] flex-1 rounded-full border border-linen bg-white px-4 text-sm text-ink outline-none placeholder:text-stone-400 focus:border-forest"
            />
            <Button
              type="submit"
              size="icon"
              aria-label="Send message"
              loading={sendMessage.isPending}
              disabled={!draft.trim()}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>
        </section>
      </div>
    </div>
  );
}
