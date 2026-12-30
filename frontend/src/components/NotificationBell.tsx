import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check } from "lucide-react";
import { apiFetch } from "../api/client";
import { cn } from "../lib/utils";

interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();

  const { data: items, isLoading, isError, refetch } = useQuery({
    queryKey: ["notifications"],
    queryFn: ({ signal }) => apiFetch<NotificationItem[]>("/api/me/notifications", { signal }),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const unread = (items || []).filter((n) => !n.read_at).length;

  const markRead = async (id: string) => {
    await apiFetch(`/api/me/notifications/${id}/read`, { method: "POST" });
    qc.invalidateQueries({ queryKey: ["notifications"] });
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Notifications (${unread} unread)`}
        className="relative flex h-11 w-11 items-center justify-center rounded-full border border-linen bg-white text-stone-600 shadow-soft transition-smooth hover:border-olive hover:text-ink"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-terracotta-500 px-1 text-xs font-semibold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="animate-enter absolute right-0 mt-2 w-80 overflow-hidden rounded-[20px] border border-linen bg-white shadow-lift"
        >
          <div className="flex items-center justify-between border-b border-ivory px-4 py-3">
            <span className="font-serif text-base font-medium text-ink">Notifications</span>
            <span className="text-xs text-stone-500">{unread} unread</span>
          </div>
          <div className="max-h-80 divide-y divide-ivory overflow-y-auto">
            {isLoading ? (
              <div className="px-4 py-6 text-center text-xs text-stone-500">
                Loading notifications…
              </div>
            ) : isError ? (
              <div className="flex items-center justify-between px-4 py-4 text-xs text-rose-700">
                <span>Could not load notifications.</span>
                <button
                  type="button"
                  onClick={() => refetch()}
                  className="font-semibold underline"
                >
                  Retry
                </button>
              </div>
            ) : !items?.length ? (
              <div className="px-4 py-8 text-center text-xs text-stone-500">
                You're all caught up.
              </div>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  className={cn("px-4 py-3 text-xs", !n.read_at && "bg-sage-50/60")}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-ink">{n.title}</span>
                    {!n.read_at && (
                      <button
                        type="button"
                        onClick={() => markRead(n.id)}
                        aria-label={`Mark "${n.title}" as read`}
                        className="shrink-0 rounded-full p-1 text-forest hover:bg-sage-100"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {n.body && <p className="mt-1 leading-relaxed text-stone-600">{n.body}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
