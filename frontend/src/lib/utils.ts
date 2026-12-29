import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { differenceInMinutes } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDuration(startsAt: string, endsAt: string): string {
  const mins = Math.max(15, differenceInMinutes(new Date(endsAt), new Date(startsAt)));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} hr` : `${h}h ${m}m`;
}

export function formatInZone(isoUtc: string, tz: string): string {
  try {
    return formatInTimeZone(new Date(isoUtc), tz, "d MMM yyyy, h:mm a zzz");
  } catch {
    return new Date(isoUtc).toLocaleString();
  }
}

export function getInitials(name?: string | null): string {
  if (!name) return "AG";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}
