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

  const { data: items } = useQuery({
    queryKey: ["notifications"],
    queryFn: ({ signal }) => apiFetch<NotificationItem[]>("/api/me/notifications", { signal }),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const unread = (items || []).filter((n) => !n.read_at).length;

  const markRead = async (id: string) => {
    await apiFetch(`/api/me/notifications/${id}/read`, { method: "POST" });
    qc.invalidateQueries({ queryKey: ["notifications"] });
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications (${unread} unread)`}
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-sand-200 bg-white text-stone-600 shadow-sm transition-smooth hover:border-sage-400 hover:text-charcoal"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-terracotta-500 px-1 text-[10px] font-semibold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-lift">
          <div className="flex items-center justify-between border-b border-sand-100 px-4 py-2.5">
            <span className="font-serif text-sm text-charcoal">Notifications</span>
            <span className="text-[11px] text-stone-500">{unread} unread</span>
          </div>
          <div className="max-h-80 divide-y divide-sand-100 overflow-y-auto">
            {!items?.length ? (
              <div className="px-4 py-8 text-center text-xs text-stone-500">
                You're all caught up.
              </div>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  className={cn("px-4 py-3 text-xs", !n.read_at && "bg-sage-50/50")}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-charcoal">{n.title}</span>
                    {!n.read_at && (
                      <button
                        onClick={() => markRead(n.id)}
                        title="Mark as read"
                        className="shrink-0 rounded-full p-1 text-sage-700 hover:bg-sage-100"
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
