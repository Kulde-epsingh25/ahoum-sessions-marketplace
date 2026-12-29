import { useState } from "react";
import type { SessionItem } from "../api/types";
import { BRAND_IMAGES } from "../lib/images";
import { inferSessionCategory } from "../lib/media";
import { cn } from "../lib/utils";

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
  const fallbackPhoto = BRAND_IMAGES.categories[category] || BRAND_IMAGES.categories.Meditation;
  const [imgFailed, setImgFailed] = useState(false);

  // Always prefer creator-uploaded MinIO image_url over curated category default
  const src = !imgFailed && session.image_url ? session.image_url : fallbackPhoto;

  return (
    <div className={cn("relative overflow-hidden bg-ivory", className)}>
      <img
        src={src}
        alt={session.title}
        loading="lazy"
        onError={() => {
          if (session.image_url && !imgFailed) setImgFailed(true);
        }}
        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
      />
      {showBadge && (
        <span className="absolute left-3 top-3 rounded-full bg-cream/90 px-2.5 py-0.5 text-[11px] font-medium text-ink shadow-sm backdrop-blur">
          {category}
        </span>
      )}
    </div>
  );
}
