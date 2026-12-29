import type { SessionItem } from "../api/types";
import { inferSessionCategory } from "../lib/media";
import { cn } from "../lib/utils";

const ART_STYLES: Record<
  string,
  { bg: string; accent: string; ring: string; label: string }
> = {
  Breathwork: {
    bg: "from-[#E6EFE9] via-[#F2EDE4] to-[#DCE7DF]",
    accent: "#476A56",
    ring: "#8FA998",
    label: "Breathwork",
  },
  "Sound Healing": {
    bg: "from-[#F5EBE2] via-[#FAF3EA] to-[#EAD7C7]",
    accent: "#9E5B40",
    ring: "#C9967D",
    label: "Sound Healing",
  },
  Journaling: {
    bg: "from-[#EFECE6] via-[#FAF8F5] to-[#E3DDD0]",
    accent: "#6B5E4C",
    ring: "#B5A792",
    label: "Journaling",
  },
  Meditation: {
    bg: "from-[#E3EAE6] via-[#F4F7F5] to-[#ECE6DC]",
    accent: "#395645",
    ring: "#7A9987",
    label: "Meditation",
  },
};

export function SessionCover({
  session,
  className,
  showBadge = true,
}: {
  session: Pick<SessionItem, "title" | "description" | "image_url">;
  className?: string;
  showBadge?: boolean;
}) {
  const category = inferSessionCategory(session);
  const style = ART_STYLES[category] || ART_STYLES.Meditation;

  if (session.image_url) {
    return (
      <div className={cn("relative overflow-hidden bg-sand-100", className)}>
        <img
          src={session.image_url}
          alt={session.title}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        {showBadge && (
          <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-medium text-charcoal backdrop-blur">
            {style.label}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative flex items-center justify-center overflow-hidden bg-gradient-to-br",
        style.bg,
        className
      )}
      aria-label={`${style.label} session cover`}
    >
      {/* Minimal botanical / sacred-geometry editorial motif */}
      <svg
        viewBox="0 0 400 220"
        className="h-full w-full opacity-90 transition-transform duration-500 group-hover:scale-[1.04]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="200" cy="110" r="76" stroke={style.ring} strokeWidth="1" strokeOpacity="0.45" />
        <circle cx="200" cy="110" r="52" stroke={style.accent} strokeWidth="1" strokeOpacity="0.3" />
        <circle cx="200" cy="110" r="24" fill={style.accent} fillOpacity="0.14" />
        <path
          d="M120 176C148 134 174 114 200 114C226 114 252 134 280 176"
          stroke={style.accent}
          strokeWidth="1.2"
          strokeOpacity="0.35"
        />
        <path
          d="M168 110C180 86 190 74 200 74C210 74 220 86 232 110C220 134 210 146 200 146C190 146 180 134 168 110Z"
          stroke={style.accent}
          strokeWidth="1.1"
          strokeOpacity="0.4"
          fill={style.accent}
          fillOpacity="0.06"
        />
        <circle cx="200" cy="110" r="4" fill={style.accent} fillOpacity="0.65" />
      </svg>

      {showBadge && (
        <span className="absolute left-3 top-3 rounded-full bg-white/85 px-2.5 py-0.5 text-[11px] font-medium text-charcoal shadow-sm backdrop-blur">
          {style.label}
        </span>
      )}
    </div>
  );
}
