import {
  CheckCircle2,
  Clock,
  FileEdit,
  Globe,
  RotateCcw,
  TimerOff,
  XCircle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "../lib/utils";

interface BadgeStyle {
  label: string;
  cls: string;
  icon: LucideIcon;
}

const BADGE_MAP: Record<string, BadgeStyle> = {
  published: {
    label: "Published",
    cls: "border-emerald-200 bg-emerald-50 text-emerald-800",
    icon: Globe,
  },
  draft: {
    label: "Draft",
    cls: "border-linen bg-ivory text-stone-700",
    icon: FileEdit,
  },
  held: {
    label: "Held",
    cls: "border-amber-200 bg-amber-50 text-amber-800",
    icon: Clock,
  },
  confirmed: {
    label: "Confirmed",
    cls: "border-emerald-200 bg-emerald-50 text-emerald-800",
    icon: CheckCircle2,
  },
  expired: {
    label: "Expired",
    cls: "border-rose-200 bg-rose-50 text-rose-700",
    icon: TimerOff,
  },
  cancelled: {
    label: "Cancelled",
    cls: "border-rose-200 bg-rose-50 text-rose-700",
    icon: XCircle,
  },
  refund_pending: {
    label: "Refund pending",
    cls: "border-sky-200 bg-sky-50 text-sky-800",
    icon: RotateCcw,
  },
  refunded: {
    label: "Refunded",
    cls: "border-linen bg-ivory text-stone-700",
    icon: CheckCircle2,
  },
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const entry = BADGE_MAP[status] || {
    label: status.replace(/_/g, " "),
    cls: "border-linen bg-ivory text-stone-700",
    icon: Clock,
  };
  const Icon = entry.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
        entry.cls,
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{entry.label}</span>
    </span>
  );
}
