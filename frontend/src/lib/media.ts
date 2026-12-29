import type { SessionItem } from "../api/types";
import { BRAND_IMAGES } from "./images";

export const CATEGORY_OPTIONS = [
  "All",
  "Breathwork",
  "Meditation",
  "Sound Healing",
  "Journaling",
] as const;

export type CategoryFilter = (typeof CATEGORY_OPTIONS)[number];

/** Resolve a display category from authoritative backend category_name first, falling back to title/description. */
export function inferSessionCategory(
  session: Pick<SessionItem, "title" | "description" | "category_name">
): Exclude<CategoryFilter, "All"> {
  if (session.category_name) {
    const match = CATEGORY_OPTIONS.find(
      (c) => c !== "All" && c.toLowerCase() === session.category_name?.toLowerCase()
    );
    if (match && match !== "All") return match;
  }
  const text = `${session.title} ${session.description}`.toLowerCase();
  if (text.includes("sound") || text.includes("bowl") || text.includes("rest")) return "Sound Healing";
  if (text.includes("breath") || text.includes("pranayama")) return "Breathwork";
  if (text.includes("journal") || text.includes("writing")) return "Journaling";
  return "Meditation";
}

/** Return uploaded MinIO image_url when present, otherwise the verified local editorial cover photo. */
export function getSessionCoverUrl(
  session: Pick<SessionItem, "title" | "description" | "image_url" | "category_name">
): string {
  if (session.image_url) return session.image_url;
  const cat = inferSessionCategory(session);
  return BRAND_IMAGES.categories[cat] || BRAND_IMAGES.categories.Meditation;
}
