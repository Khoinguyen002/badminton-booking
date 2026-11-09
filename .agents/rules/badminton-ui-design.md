---
trigger: always_on
---

# Badminton Booking UI Design Standard

Applies to all user-interface changes under `frontend/src/` (components, styling, markup, dialogs, schedules).

1. **Aesthetic Target**: Luxury Badminton Court Green — deep athletic court greens (`#063524`, `#0a4832`, `#0e5a3f`), warm gold accents (`#d4b46a`), crisp white surfaces (`#ffffff`), and subtle sage/mint tints (`#f3f6f4`, `#f8faf9`, `#e6f3ed`). Do not introduce random purple, blue, neon, or high-saturation unbranded palettes.
2. **Skills Reference**: When modifying or creating frontend components or CSS, consult the companion skill handbook at `.agents/skills/badminton-ui/SKILL.md` for exact recipes, DOM structures, and CSS classes.
3. **Unified Domain Terminology (STRICT)**:
   - **Venue / Facility**: Always use **"Điểm sân"** — **NEVER** use "Cụm sân".
   - **Badminton Court**: Always use **"Sân"** — **NEVER** use "Sân con".
   - Keep terminology consistent across all UI labels, table headers, toasts, confirmations, and tooltips.
4. **Color Tokens & CSS Custom Properties**:
   - Always leverage established `:root` variables from `frontend/src/App.css`:
     * Deep Greens: `--court-900: #063524`, `--court-800: #0a4832`, `--court-700: #0e5a3f`, `--court-600: #14704f`, `--court-100: #e6f3ed`, `--court-50: #f2f9f6`
     * Gold Accents: `--gold-accent: #d4b46a`, `--gold-soft: rgba(212, 180, 106, 0.18)`
     * Surfaces & Backgrounds: `--bg-page: #f3f6f4`, `--bg-surface: #ffffff`, `--bg-subtle: #f8faf9`
     * Text Hierarchy: `--text-strong: #0f1f18`, `--text-body: #263830`, `--text-muted: #5c7067`
     * Borders: `--border-soft: #dde6e1`, `--border-strong: #c5d4cc`
     * Danger / Destructive: `--danger: #b91c1c`, `--danger-bg: #fef2f2`, `--danger-border: #fecaca`
   - Never hardcode arbitrary hex colors for primary surfaces, court states, or borders.
5. **Button Hierarchy**:
   - **Primary Action (`.btn-primary`)**: Deep court green `var(--court-800)`, hover `var(--court-900)`, white text. (Exception: inside `.booking-bar`, primary checkout button inverts to white fill with `var(--court-900)` text).
   - **Secondary Action (`.btn-secondary`)**: Clean white surface with `var(--border-strong)`, hover `var(--bg-subtle)`.
   - **Danger / Destructive (`.btn-danger`)**: Soft red `var(--danger-bg)` with `var(--danger)` text and border `var(--danger-border)`.
   - **Compact Card Actions (`.btn-card-action`)**: Subtle border button for cards/tables; variants `.btn-action-primary` (court green tint) and `.btn-action-danger` (soft red).
   - **Quick Fill (`.btn-quick-fill`)**: Court-50 badge button with gold `ZapIcon` for rapid pricing actions.
   - **Disabled State**: `opacity: 0.5; cursor: not-allowed;` for all buttons.
6. **SVG Icon Family (`frontend/src/components/icons.tsx`)**:
   - Always import icons exclusively from `icons.tsx`.
   - Format: Single unified outline SVG family with `stroke="currentColor"`, `strokeWidth="1.8"` (or 2/2.4 for emphasis), `strokeLinecap="round"`, `strokeLinejoin="round"`, and `aria-hidden="true"`.
   - Available icons: `CourtIcon`, `ClusterIcon`, `BookingIcon`, `MapPinIcon`, `ZapIcon`, `CalendarIcon`, `ClockIcon`, `UserIcon`, `KeyIcon`, `LogoutIcon`, `SlidersIcon`, `CheckIcon`, `ChevronRightIcon`, `BrandShuttlecockIcon`, `TrendDownIcon`, `TrendUpIcon`, `TicketIcon`, `PlusIcon`, `EditIcon`, `TrashIcon`, `InfoIcon`, `CloseIcon`, `LockIcon`.
   - **NO EMOJI** as UI icons or action triggers.
7. **Tab & Navigation Architecture**:
   - **Header Nav (`.nav`)**: Luxury dark glassmorphism (`rgba(3, 26, 18, 0.68)`, blur 14px, gold border `rgba(212, 180, 106, 0.28)`), active tab is a clean white capsule with dark text.
   - **Admin Main Tabs (`.admin-main-tabs`)**: Executive segmented bar with `.admin-main-tab-btn`; active state uses emerald gradient `linear-gradient(135deg, #0e5a3f 0%, #063524 100%)`, gold icon, and count badge.
   - **Filter Tabs (`.cluster-tabs`)**: Modern capsule bar (`#f0f4f2`), active state is a crisp white pill with gentle shadow.
   - **Auth Mode Tabs (`.mode-tabs`)**: 2-column segmented pill bar.
8. **Schedule Grid & Slot States**:
   - **Sticky Alignment**: First column (`.sticky-col`) must have `position: sticky; left: 0; z-index: 2` (header background `var(--court-900)`, body background `#fbfdfc`). Group headers (`.cluster-group-header`) must remain visible with `position: sticky; left: 0; z-index: 1`.
   - **Slot States**:
     * Free / Available (`.slot-free`): `var(--court-50)` background, green border `#6ee7b7`, text `var(--court-800)`.
     * Selected (`.slot-selected`): `var(--court-800)` background, border `var(--court-900)`, text `#ffffff`.
     * Booked (`.slot-booked`): pale red `#fef2f2`, border `#fecaca`, text `#991b1b`, displays "Kín".
     * Disabled (`.slot-disabled`): neutral `#f3f5f4`, dashed border `#cbd5e1`, text `#94a3b8`, displays "BT" (bảo trì), "—" (quá giờ), or "Khóa" (khóa slot / đơn giá <= 0).
   - **Dynamic Price Trend Indicators**: Corner badges `.slot-corner-down` (emerald green `#10b981`) and `.slot-corner-up` (coral red `#ef4444`).
9. **Venue Accordion & Pricing Management**:
   - Group venues into `.venue-accordion-list` with `.venue-accordion-item`.
   - Accordion header features `.venue-accordion-chevron` rotating 90° when `.is-expanded`.
   - Courts within venue render as `.court-item-card` with an hourly 16-slot pricing grid (`.court-slots-grid`) and slot toggle button (`.slot-avail-toggle` / `.slot-avail-toggle.is-locked`).
10. **Modals & Dialogs**:
    - Backdrop: `position: fixed; inset: 0; z-index: 1000; background: rgba(6, 53, 36, 0.45); backdrop-filter: blur(3px)`.
    - Dialog: `max-width: 640px; border-radius: 16px; border: 1px solid rgba(14, 90, 63, 0.18); box-shadow: 0 20px 48px -10px rgba(6, 53, 36, 0.38)`.
    - Header: `.modal-header` with soft sage gradient, title, and `.btn-modal-close`.
    - Footer: `.modal-footer` with secondary action left/right and primary action right.
11. **Typography & Tabular Numerics**:
    - Primary font: `Plus Jakarta Sans`, system-ui fallback.
    - All pricing, currency amounts, slot hours, and numerical columns must specify `font-variant-numeric: tabular-nums` to eliminate jitter.
12. **Motion, Skeletons & Responsiveness**:
    - Transitions: `0.15s – 0.2s cubic-bezier(0.16, 1, 0.3, 1)`. No exaggerated bounces.
    - Skeletons: Shimmer with `court-skeleton-shimmer` on `.skeleton-box`.
    - Respect `@media (prefers-reduced-motion: reduce)` by disabling shimmer animations.
    - Maintain horizontal scrollability on data tables with `.table-scroll` and preserve sticky column legibility on mobile.
