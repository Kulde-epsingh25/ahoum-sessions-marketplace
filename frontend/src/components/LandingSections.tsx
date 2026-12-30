import { useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { cn } from "../lib/utils";

interface DomainItem {
  id: string;
  label: string;
  headline: string;
  description: string;
  query: string;
  practices: string[];
}

const DOMAINS: DomainItem[] = [
  {
    id: "mind",
    label: "Mind",
    headline: "Quiet the noise, notice what matters.",
    description:
      "Simple guided sessions that help you step back from mental overload and practice steady attention.",
    query: "meditation",
    practices: ["Vedic Meditation", "Guided Stillness", "Mindful Presence"],
  },
  {
    id: "body",
    label: "Body",
    headline: "Come back into your breath.",
    description:
      "Nervous-system-friendly breathwork and grounding flows designed for everyday tension and energy.",
    query: "breathwork",
    practices: ["Pranayama", "Box Breathing", "Somatic Reset"],
  },
  {
    id: "rest",
    label: "Rest",
    headline: "Give yourself permission to slow down.",
    description:
      "Restorative sound-bath immersion and evening stillness sessions to help you unwind after long days.",
    query: "sound",
    practices: ["Sound Bath", "Singing Bowls", "Deep Rest"],
  },
  {
    id: "self",
    label: "Self",
    headline: "Reflect honestly, without hurry.",
    description:
      "Small-group journaling circles with gentle prompts that turn scattered thoughts into clarity.",
    query: "journaling",
    practices: ["Gratitude Journaling", "Self-Inquiry", "Evening Reflection"],
  },
  {
    id: "focus",
    label: "Focus",
    headline: "Begin the day grounded and clear.",
    description:
      "Morning breath and meditation sessions that trade rushed scrolling for deliberate presence.",
    query: "morning",
    practices: ["Morning Breathwork", "Intention Setting", "Single-Tasking"],
  },
];

const JOURNEY_STEPS = [
  { step: "Today", title: "Discovery", text: "Choose a practice that matches how you feel right now." },
  { step: "Session 1", title: "Awareness", text: "Show up for a calm, small-group live session with a real guide." },
  { step: "Week 2", title: "Grounding", text: "Build a rhythm with calendar invites and saved upcoming sessions." },
  { step: "Ongoing", title: "Stillness", text: "Return whenever you need a quiet hour to reset and reconnect." },
];

const FAQS = [
  {
    q: "What is Ahoum Sessions and how does it work?",
    a: "Ahoum Sessions is a live marketplace for small-group breathwork, meditation, sound healing, and mindful journaling. Browse upcoming sessions, reserve a seat atomically, and unlock the private meeting link once confirmed.",
  },
  {
    q: "How does the 3-minute seat hold work?",
    a: "When you click Book Now on a paid session, your seat is temporarily held for 3 minutes while you complete payment. If you close the payment window, click Back, or leave the page, your seat is released immediately so someone else can book.",
  },
  {
    q: "What happens if a session is full?",
    a: "Full sessions automatically switch to a Join Waitlist button. You can track your waitlisted sessions and receive updates when capacity changes.",
  },
  {
    q: "Can I cancel a booking or get a refund?",
    a: "Yes. Every session displays its cancellation cutoff upfront (typically 24 hours before start). Paid bookings cancelled within the window — or cancelled/rescheduled by the host — move automatically to refund processing.",
  },
  {
    q: "Are meeting links private?",
    a: "Yes. Meeting links are stripped from public API responses and revealed only to the session creator and confirmed guests.",
  },
  {
    q: "Is Ahoum Sessions therapy or medical advice?",
    a: "No. Sessions on Ahoum are educational and mindfulness experiences, not medical treatment, diagnosis, or licensed therapy.",
  },
  {
    q: "How can I host my own sessions?",
    a: "Sign in, open your dashboard (My Mindful Space), and click Become a Creator to unlock Creator Studio — where you can draft, upload cover images, publish, and track attendee bookings.",
  },
];

export function InteractiveDomainsSection({
  onSelectQuery,
}: {
  onSelectQuery: (query: string) => void;
}) {
  const [activeId, setActiveId] = useState(DOMAINS[0].id);
  const active = DOMAINS.find((d) => d.id === activeId) || DOMAINS[0];

  return (
    <section className="space-y-6 rounded-[28px] border border-sage-200/70 bg-sage-50/75 p-6 sm:p-8 lg:p-10">
      <div className="max-w-xl">
        <span className="inline-flex rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-olive">
          One system, many ways in
        </span>
        <h2 className="mt-2 font-serif text-3xl font-semibold text-ink sm:text-4xl">
          Start with what matters most right now
        </h2>
        <p className="mt-2 text-sm text-stone-600">
          Choose a focus area below to discover live practices that meet you where you are.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {DOMAINS.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => setActiveId(d.id)}
            className={cn(
              "min-h-[44px] rounded-full border px-5 text-sm font-medium transition-smooth",
              d.id === active.id
                ? "border-forest bg-forest text-cream shadow-soft"
                : "border-linen bg-white text-stone-600 hover:border-olive hover:text-ink"
            )}
          >
            {d.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-8 border-t border-linen pt-8 lg:grid-cols-12 lg:items-start">
        <div className="space-y-4 lg:col-span-7">
          <span className="inline-block text-xs font-semibold uppercase tracking-[0.14em] text-olive">
            {active.label}
          </span>
          <h3 className="font-serif text-3xl text-ink sm:text-4xl">{active.headline}</h3>
          <p className="max-w-lg text-sm leading-relaxed text-stone-600 sm:text-base">{active.description}</p>
          <button
            type="button"
            onClick={() => onSelectQuery(active.query)}
            className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-forest px-6 text-sm font-semibold text-cream transition-smooth hover:bg-sage-700"
          >
            Explore {active.label.toLowerCase()} sessions <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 lg:col-span-5">
          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-stone-500">
            Related practices
          </div>
          <ul className="divide-y divide-linen border-y border-linen">
            {active.practices.map((p) => (
              <li
                key={p}
                className="py-3 text-sm font-medium text-ink"
              >
                {p}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function JourneyTimelineSection() {
  return (
    <section className="space-y-6 py-10 md:py-16">
      <div>
        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-olive">
          A rhythm, not a race
        </span>
        <h2 className="mt-1 font-serif text-3xl text-ink sm:text-[32px]">
          Your journey at Ahoum
        </h2>
        <p className="mt-1.5 max-w-xl text-sm text-stone-600">
          Change rarely arrives all at once. It gathers quietly, one honest session at a time.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {JOURNEY_STEPS.map((s, idx) => (
          <div
            key={s.title}
            className="space-y-2.5 rounded-[20px] border border-linen bg-white p-5 shadow-soft transition-smooth hover:-translate-y-0.5 hover:border-olive"
          >
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-terracotta-50 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-[0.1em] text-brand-clay-text">
                {s.step}
              </span>
              <span className="font-serif text-sm font-medium text-stone-500">0{idx + 1}</span>
            </div>
            <h3 className="font-serif text-2xl font-medium text-ink">{s.title}</h3>
            <p className="text-sm leading-relaxed text-stone-600">{s.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function FaqSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section className="space-y-6 py-10 md:py-16">
      <div>
        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-olive">
          Questions & Clarity
        </span>
        <h2 className="mt-1 font-serif text-3xl text-ink sm:text-[32px]">
          Frequently asked questions
        </h2>
      </div>

      <div className="divide-y divide-linen overflow-hidden rounded-[20px] border border-linen bg-white shadow-soft">
        {FAQS.map((item, idx) => {
          const open = openIdx === idx;
          return (
            <div key={item.q}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenIdx(open ? null : idx)}
                className="flex min-h-[56px] w-full items-center justify-between gap-4 px-6 py-4 text-left transition-smooth hover:bg-ivory"
              >
                <span className="font-serif text-xl font-medium text-ink">
                  {item.q}
                </span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 text-stone-500 transition-transform duration-150",
                    open && "rotate-180 text-forest"
                  )}
                />
              </button>
              {open && (
                <div className="animate-enter px-6 pb-5 text-sm leading-relaxed text-stone-600">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
