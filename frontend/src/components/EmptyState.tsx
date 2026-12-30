import type { ReactNode } from "react";
import { cn } from "../lib/utils";

interface EmptyStateProps {
  message: string;
  action?: ReactNode;
  className?: string;
}

/** Calm empty state: minimal line illustration drawn in code, one sentence, one action. */
export function EmptyState({ message, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[20px] border border-linen bg-white px-6 py-12 text-center shadow-soft",
        className
      )}
    >
      <svg
        viewBox="0 0 80 56"
        className="mb-4 h-14 w-20 text-olive"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M12 40h56"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeOpacity="0.45"
        />
        <path
          d="M24 40a16 16 0 0 1 32 0"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="40" cy="24" r="3" stroke="#A87358" strokeWidth="1.4" />
        <path
          d="M18 46h44"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeOpacity="0.25"
        />
      </svg>
      <p className="max-w-sm font-serif text-xl text-ink">{message}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
