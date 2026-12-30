import type { ReactNode } from "react";
import { cn } from "../lib/utils";

interface CategoryChipProps {
  label: string;
  icon?: ReactNode;
  selected?: boolean;
  onClick: () => void;
  className?: string;
}

export function CategoryChip({
  label,
  icon,
  selected = false,
  onClick,
  className,
}: CategoryChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-smooth focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest active:scale-[0.98]",
        selected
          ? "border-forest bg-forest text-cream shadow-soft"
          : "border-linen bg-white text-stone-600 hover:border-olive hover:text-ink",
        className
      )}
    >
      {icon && <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center">{icon}</span>}
      <span>{label}</span>
    </button>
  );
}

/** Horizontal scroll container on mobile with subtle cream edge fades. */
export function CategoryChipStrip({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <div className="flex gap-2 overflow-x-auto pb-1 pr-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-cream to-transparent md:hidden"
      />
    </div>
  );
}
