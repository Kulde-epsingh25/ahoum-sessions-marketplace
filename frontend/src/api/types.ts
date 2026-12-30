export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar_url: string;
  role: "user" | "creator";
  created_at: string;
}

export interface SessionItem {
  id: string;
  creator_id?: string;
  creator_name?: string;
  title: string;
  description: string;
  category_slug?: string | null;
  category_name?: string | null;
  tags?: string[];
  session_format?: "remote" | "in_person" | "hybrid";
  starts_at: string;
  ends_at: string;
  creator_tz: string;
  capacity: number;
  seats_taken: number;
  seats_available: number;
  price_paise: number;
  cancel_cutoff_hours: number;
  image_url: string;
  status: "draft" | "published" | "cancelled";
  meeting_link?: string;
  user_booking_id?: string | null;
  user_booking_status?: string | null;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface BookingItem {
  id: string;
  session_id: string;
  session_title: string;
  session_starts_at: string;
  session_ends_at: string;
  session_creator_tz: string;
  session_image_url: string;
  status: "held" | "confirmed" | "expired" | "refund_pending" | "refunded" | "cancelled";
  hold_expires_at: string | null;
  price_paise: number;
  cutoff_hours: number;
  starts_at_booked: string;
  schedule_changed: boolean;
  meeting_link: string | null;
  razorpay_order_id: string | null;
  razorpay_key_id?: string | null;
  created_at: string;
}

export interface CreatorBookingRow {
  id: string;
  user_name: string;
  user_email: string;
  status: string;
  price_paise: number;
  schedule_changed: boolean;
  created_at: string;
}

export interface PractitionerItem {
  id: string;
  name: string;
  avatar_url: string;
  headline: string;
  bio: string;
  modalities: string[];
  languages: string[];
  years_experience: number | null;
  is_verified: boolean;
  upcoming_sessions_count: number;
}

export interface PractitionerDetail extends PractitionerItem {
  upcoming_sessions: SessionItem[];
}

export interface PracticeItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  modality: "breathwork" | "meditation" | "journaling" | "reflection";
  intention: "calm" | "focus" | "reflect" | "rest";
  format: "interactive" | "text";
  duration_minutes: number;
  level: string;
  instructions: string[];
  config: {
    inhale?: number;
    hold?: number;
    exhale?: number;
    hold_out?: number;
    cycles?: number;
    prompts?: string[];
  };
  user_saved: boolean;
  user_completed_count: number;
  user_last_completed_at: string | null;
}

export interface ConversationMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  provider: string;
  safety_flagged: boolean;
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail {
  id: string;
  title: string;
  messages: ConversationMessage[];
  created_at: string;
  updated_at: string;
}

export interface GrowthGoal {
  id: string;
  title: string;
  archived: boolean;
  created_at: string;
}

export interface ReflectionItem {
  id: string;
  prompt: string;
  body: string;
  created_at: string;
  updated_at: string;
}

export interface GrowthTimelineEvent {
  id: string;
  kind: "reflection" | "practice" | "session";
  title: string;
  summary: string;
  occurred_at: string;
}

export function formatPrice(paise: number): string {
  if (paise <= 0) return "Free";
  return `₹${(paise / 100).toFixed(0)}`;
}

export function formatLocalDateTime(isoUtc: string): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(isoUtc));
}
