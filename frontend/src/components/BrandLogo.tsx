import { cn } from "../lib/utils";

interface BrandLogoProps {
  variant?: "dark" | "light";
  compact?: boolean;
  className?: string;
}

/**
 * Refined abstract Ahoum symbol: open circle + horizon + rising sun breath arc.
 * Reuses semantic brand colors so light/dark variants stay consistent.
 */
export function BrandLogo({ variant = "dark", compact = false, className }: BrandLogoProps) {
  const stroke = variant === "light" ? "var(--bg-page)" : "var(--color-forest)";
  const accent = variant === "light" ? "var(--color-botanical-mist)" : "var(--color-clay-text)";
  const textPrimary = variant === "light" ? "text-cream" : "text-ink";
  const textSub = variant === "light" ? "text-mist" : "text-stone-500";

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        viewBox="0 0 36 36"
        className={cn(compact ? "h-7 w-7" : "h-8 w-8", "shrink-0")}
        fill="none"
        aria-hidden="true"
      >
        {/* Open circle representing breath & continuity */}
        <path
          d="M27.6 11.4A12.5 12.5 0 1 0 30.5 19"
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Rising sun / inner stillness dot */}
        <circle cx="18" cy="18.5" r="3.4" stroke={accent} strokeWidth="1.5" />
        {/* Horizon line */}
        <path d="M9.5 23.5h17" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className={cn("font-serif text-xl font-semibold tracking-tight", textPrimary)}>
            Ahoum
          </span>
          <span
            className={cn(
              "mt-0.5 text-xs font-medium uppercase tracking-[0.22em]",
              textSub
            )}
          >
            Sessions
          </span>
        </span>
      )}
    </span>
  );
}
