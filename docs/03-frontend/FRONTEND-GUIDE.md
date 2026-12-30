# Frontend Documentation

**Stack:** React 19 · TypeScript · Vite 6 · Tailwind CSS 3 · React Router 7 · TanStack Query 5 · React Hook Form + Zod · Lucide React · Sonner · Recharts.

---

## 1. Design System & Semantic Tokens

Defined centrally in `frontend/tailwind.config.js` and `frontend/src/index.css`:

| Semantic Token | Hex | Intended Use | Contrast on Cream `#FAF7F1` |
| :--- | :--- | :--- | :--- |
| `surface-page` / `cream` | `#FAF7F1` | Main page background | — |
| `surface-section` / `ivory` | `#F6F2EA` | Warm section tints & subtle bands | — |
| `surface-card` / `white` | `#FFFFFF` | Cards, dialogs, inputs | — |
| `linen` | `#E9E0D2` | Subtle borders & dividers | Decorative |
| `brand-forest` / `forest` | `#3E493A` | Primary actions, active emphasis | **8.85:1 (AA/AAA)** |
| `brand-olive` / `olive` | `#646B50` | Secondary accents, eyebrows, icons | **5.22:1 (AA)** |
| `brand-sage` / `sage-400` | `#92947A` | Decorative fills & borders only (never body text) | Decorative |
| `brand-clay-text` / `terracotta-600` | `#8E5E46` | Small warm labels & timeline tags | **5.18:1 (AA)** |
| `content-primary` / `ink` | `#38352F` | Headings & primary body copy | **11.43:1 (AAA)** |
| `content-secondary` / `stone-600` | `#545047` | Supporting descriptions | **7.5+:1 (AAA)** |
| `content-muted` / `stone-500` | `#6E695F` | Placeholders, icons, metadata | **5.1+:1 (AA)** |
| `status-danger` | `#8E3F33` | Destructive buttons & validation errors | **6.1+:1 (AA)** |

### Typography & Motion Rules
- **Display / Editorial:** `Cormorant Garamond` (headings, brand wordmark, selected card titles).
- **Interface / Body:** `Manrope` (navigation, buttons, forms, descriptions, metadata — minimum `12px` / `text-xs`).
- **Motion:** GPU-composited `transform` and `opacity` only (`150ms` hover, `250ms–280ms` enter/page transition, `350ms` overlay, `cubic-bezier(0.22, 1, 0.36, 1)`). Global `@media (prefers-reduced-motion: reduce)` rule respects user preferences.
- **Tactile & Accessible UI:** `44px` minimum touch targets on buttons/inputs/tabs, explicit disabled colors (no washed-out opacity), frosted glass sticky header (`bg-cream/80 backdrop-blur-md`).

---

## 2. Reusable Component Catalog (`frontend/src/components/`)

| Component | Purpose |
| :--- | :--- |
| `Layout.tsx` | Frosted glass sticky header (4 primary links: Explore, Practitioners, Practices, AI Companion), authenticated account dropdown, page-enter transition, mobile bottom nav |
| `BrandLogo.tsx` | Open-circle + horizon + rising sun SVG using CSS custom properties |
| `PaymentModal.tsx` | 3-step checkout (`Review → Pay → Confirmed`), exact refund cutoff date/time, calm SVG hold ring, polling (`"We are confirming"`), drawn checkmark, `.ics` download |
| `ui/button.tsx` | Variants: `primary`, `secondary`, `outline`, `ghost`, `danger`, `link`; width-preserving `loading` spinner, icon nudge |
| `ui/form-fields.tsx` | `Input`, `Textarea`, `Select`, `Checkbox`, `Switch`, `DateTimeField`, `PriceField` (rupees → paise) |
| `ui/Dialog.tsx` | Focus-trapped modal morphing into a bottom sheet under `640px` + `ConfirmDialog` |
| `ui/skeleton.tsx` | Warm `.skeleton-shimmer` loaders (`SessionCardSkeleton`, `SessionDetailSkeleton`, `TableRowSkeleton`) |
| `StatusBadge.tsx` | Icon + word status indicator (never color alone) |
| `SeatMeter.tsx` | Accessible `progressbar` with terracotta urgency at `<= 3` seats left |
| `CategoryChip.tsx` | Scrollable icon + label category selector |
| `NotificationBell.tsx` | Authenticated dropdown backed by `/api/me/notifications` |
| `PractitionerProfileCard.tsx` | Creator Studio form for public practitioner profile (`is_verified` read-only) |
| `EmptyState.tsx` / `ErrorState.tsx` | Calm SVG empty states and plain-language retry errors |

---

## 3. Routing Hierarchy & State Management

| Route | Component | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `/` | `CatalogPage` | Public | Animated ecosystem hero, Three Ways to Grow (with imagery + AI orb), featured live sessions |
| `/explore` | `ExplorePage` | Public | Server-filtered catalog (`q`, `category`, `format`, `free=1`, `page` synced to URL) |
| `/practitioners` | `PractitionersPage` | Public | Human practitioner discovery with search & modality filter |
| `/practitioners/:id` | `PractitionerDetailPage` | Public | Practitioner profile + upcoming sessions |
| `/practices` | `PracticesPage` | Public | Self-guided library with modality tabs & intention chips |
| `/practices/:slug` | `PracticeDetailPage` | Public | Interactive breathing timer / journaling prompts + save/complete |
| `/sessions/:id` | `SessionDetailPage` | Public | Editorial detail page, sticky desktop card / fixed mobile bar, locked meeting link |
| `/companion` | `CompanionPage` | Auth required | Private AI Companion preview chat + safety guardrails |
| `/growth` | `GrowthPage` | Auth required | Private reflections, goals & unified timeline |
| `/journey` | `JourneyPage` | Auth required | Personalized hub across all pillars |
| `/dashboard` | `UserDashboardPage` | Auth required | Active/past bookings, `.ics` export, cancel dialog, profile & avatar upload |
| `/creator` | `CreatorDashboardPage` | `role=creator` | Session CRUD, image upload, attendees, Recharts, practitioner profile |
| `/auth/done` | `AuthDonePage` | Public | Split-panel Google, GitHub, Email/Password & Dev Shortcut |

- **Global Auth State:** `AuthContext` stores the short-lived access JWT **in memory only** (`api/client.ts`); refresh happens automatically via `HttpOnly` cookie on `401`.
- **Server State:** TanStack Query (`staleTime: 30_000`, `retry: 1`, `refetchOnWindowFocus: false`) caches all API queries and invalidates on mutations.

---

## 4. Build & Browser Targets

```bash
cd frontend
npm ci
npm run dev      # Local Vite dev server
npm run build    # tsc -b && vite build -> dist/
```
Nginx (`nginx-spa.conf`) serves `dist/` with SPA fallback (`try_files $uri /index.html`). No `VITE_*` secrets are used anywhere in frontend code.
