import { cn } from "../lib/utils";

interface BrandLogoProps {
  variant?: "dark" | "light";
  compact?: boolean;
  className?: string;
}

/** Minimalist open-lotus / rising-sun SVG mark + AHOUM SESSIONS wordmark. */
export function BrandLogo({ variant = "dark", compact = false, className }: BrandLogoProps) {
  const stroke = variant === "light" ? "#FAF7F1" : "#414B3A";
  const textPrimary = variant === "light" ? "text-cream" : "text-ink";
  const textSub = variant === "light" ? "text-sage-200" : "text-stone-500";

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        viewBox="0 0 44 36"
        className={cn(compact ? "h-7 w-8" : "h-8 w-10", "shrink-0")}
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M22 4c-3.8 5.2-4.2 12.6 0 21 4.2-8.4 3.8-15.8 0-21Z"
          stroke={stroke}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M22 25c-5.8-1.4-10.2-5.4-11.8-12.2 5.4.5 9.6 4.2 11.8 12.2Z"
          stroke={stroke}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M22 25c5.8-1.4 10.2-5.4 11.8-12.2-5.4.5-9.6 4.2-11.8 12.2Z"
          stroke={stroke}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M22 25c-7.4-.2-13.2-2.2-17.2-6.5 4.6-1.2 9.4-.1 14 3.8"
          stroke={stroke}
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M22 25c7.4-.2 13.2-2.2 17.2-6.5-4.6-1.2-9.4-.1-14 3.8"
          stroke={stroke}
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M11 30h22" stroke={stroke} strokeWidth="1.45" strokeLinecap="round" />
      </svg>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className={cn("font-serif text-xl font-semibold tracking-tight", textPrimary)}>
            Ahoum
          </span>
          <span
            className={cn(
              "mt-0.5 text-[9px] font-medium uppercase tracking-[0.28em]",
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
