const BADGE_MAP: Record<string, string> = {
  published: "bg-emerald-50 text-emerald-800 border-emerald-200",
  confirmed: "bg-emerald-50 text-emerald-800 border-emerald-200",
  held: "bg-amber-50 text-amber-800 border-amber-200",
  refund_pending: "bg-sky-50 text-sky-800 border-sky-200",
  refunded: "bg-stone-100 text-stone-700 border-stone-200",
  draft: "bg-stone-100 text-stone-700 border-stone-200",
  expired: "bg-rose-50 text-rose-700 border-rose-200",
  cancelled: "bg-rose-50 text-rose-700 border-rose-200",
};

export function StatusBadge({ status }: { status: string }) {
  const cls = BADGE_MAP[status] || "bg-stone-100 text-stone-700 border-stone-200";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${cls}`}
    >
      {status.replace("_", " ")}
    </span>
  );
}
