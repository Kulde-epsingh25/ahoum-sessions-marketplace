import type { SessionItem } from "../api/types";

export const CATEGORY_OPTIONS = [
  "All",
  "Breathwork",
  "Meditation",
  "Sound Healing",
  "Journaling",
] as const;

export type CategoryFilter = (typeof CATEGORY_OPTIONS)[number];

/** Infer a gentle display category from session title/description until backend Category model lands. */
export function inferSessionCategory(session: Pick<SessionItem, "title" | "description">): Exclude<CategoryFilter, "All"> {
  const text = `${session.title} ${session.description}`.toLowerCase();
  if (text.includes("sound") || text.includes("bowl") || text.includes("rest")) return "Sound Healing";
  if (text.includes("breath") || text.includes("pranayama")) return "Breathwork";
  if (text.includes("journal") || text.includes("writing")) return "Journaling";
  return "Meditation";
}

/** Pick backend MinIO image URL if uploaded, otherwise a cohesive local editorial cover. */
export function getSessionCoverUrl(session: Pick<SessionItem, "title" | "description" | "image_url">): string {
  if (session.image_url) return session.image_url;
  const cat = inferSessionCategory(session);
  switch (cat) {
    case "Breathwork":
      return "/images/session-breathwork.png";
    case "Sound Healing":
      return "/images/session-soundbath.png";
    case "Journaling":
      return "/images/session-journaling.png";
    default:
      return "/images/hero-sanctuary.png";
  }
}
