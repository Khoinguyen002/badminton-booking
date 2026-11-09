---
name: badminton-ui
description: >-
  Badminton Court Booking UI Design System & Component Library (Luxury Deep Court Green & Gold). Contains exact
  color tokens, typography, SVG icon catalogue (icons.tsx), button variants, tab styles, sticky schedule matrix,
  venue accordions, modal patterns, and strict domain terminology ("Điểm sân" and "Sân"). Use whenever creating,
  modifying, or reviewing UI components or styles in frontend/src.
---

# Badminton Booking UI Design System

Design standard and component handbook for the **Badminton Court Booking** web application.
Theme: **Luxury Deep Badminton Court Green with Gold Accents** — athletic elegance, high contrast, clean hierarchy, and responsive data density.

---

## 1. Color Palette & Design Tokens

Defined in `frontend/src/App.css` under `:root`. Never use hardcoded arbitrary hex values when an established token exists.

### Primary Athletic Green Spectrum
| Token | Hex Value | Purpose & Usage |
| :--- | :--- | :--- |
| `--court-900` | `#063524` | Deepest court green: header gradients, active sticky header cells, admin tab active state |
| `--court-800` | `#0a4832` | Primary brand green: `.btn-primary`, table header backgrounds, selected slot cells |
| `--court-700` | `#0e5a3f` | Highlight green: input focus outlines, active navigation icons, card top accents |
| `--court-600` | `#14704f` | Border and icon accent green |
| `--court-100` | `#e6f3ed` | Soft mint tint: hover states, success alerts, accordion chevron backgrounds |
| `--court-50` | `#f2f9f6` | Lightest sage wash: `.slot-free` resting background, table row hover, stat tiles |

### Luxury Gold Accents
| Token | Value | Purpose & Usage |
| :--- | :--- | :--- |
| `--gold-accent` | `#d4b46a` | Luxury metallic gold: brand badge, active tab icons, subtitle highlights |
| `--gold-soft` | `rgba(212, 180, 106, 0.18)` | User role chips, subtle badge backgrounds |

### Surfaces, Canvas & Typography
| Token | Hex Value | Purpose & Usage |
| :--- | :--- | :--- |
| `--bg-page` | `#f3f6f4` | Background canvas for the entire web page |
| `--bg-surface` | `#ffffff` | Clean white card surfaces, modals, popovers, table bodies |
| `--bg-subtle` | `#f8faf9` | Secondary surface: toolbar labels, legend background, table footers |
| `--text-strong` | `#0f1f18` | High-contrast headings, court names, table values |
| `--text-body` | `#263830` | Default body text, form labels, general content |
| `--text-muted` | `#5c7067` | Secondary explanations, hints, subtle timestamps |
| `--border-soft` | `#dde6e1` | Standard divider lines, subtle element borders |
| `--border-strong`| `#c5d4cc` | Input borders, card outlines, table grid lines |

### Feedback & Status Tokens
| Token | Value | Purpose & Usage |
| :--- | :--- | :--- |
| `--danger` | `#b91c1c` | Destructive text, cancellation actions, critical errors |
| `--danger-bg` | `#fef2f2` | Soft red fill for `.btn-danger`, `.slot-booked`, `.alert-error` |
| `--danger-border`| `#fecaca` | 1px border for error states and booked slots |
| Status Pending | `#fef3c7` / `#92400e` | Warning amber pill for bookings awaiting confirmation |
| Status Confirmed| `#e6f3ed` / `#063524` | Green pill for confirmed reservations |
| Status Completed| `#e0e7ff` / `#1e40af` | Indigo pill for completed bookings |
| Status Cancelled| `#fee2e2` / `#991b1b` | Red pill for cancelled bookings or maintenance |

---

## 2. Strict Domain Terminology Standard

To ensure a seamless, professional experience and avoid confusing the user, all agents must strictly follow these domain conventions:

| Entity | Correct Term (MANDATORY) | Forbidden Terms (DO NOT USE) | Reason & Scope |
| :--- | :--- | :--- | :--- |
| **Facility / Venue** | **Điểm sân** | *Cụm sân*, *Khu vực*, *Chi nhánh* | Consistent across customer schedule, admin management, filters, and modals. |
| **Individual Court** | **Sân** | *Sân con*, *Sân nhỏ*, *Bàn* | Clean sports terminology. E.g., "Sân 1", "Sân VIP 2", "3 sân trực thuộc". |

> [!IMPORTANT]
> Never use "Cụm sân" or "Sân con" in any user-facing text, button labels, modal titles, placeholder text, tooltips, or error notifications.

---

## 3. SVG Icon Catalogue (`frontend/src/components/icons.tsx`)

All UI icons are pure vector SVG components with uniform stroke width (`1.8px` standard, `2px` for chevrons/plus, `2.4px` for checkmark), `strokeLinecap="round"`, `strokeLinejoin="round"`, and `aria-hidden="true"`.

### Component Reference
```tsx
import {
  CourtIcon,             // Sân cầu lông / Court lines icon
  ClusterIcon,           // Điểm sân / Venue facility building icon
  BookingIcon,           // Đơn đặt sân / Booking checklist icon
  MapPinIcon,            // Vị trí bản đồ / Location pin
  ZapIcon,               // Thao tác nhanh / Quick pricing lightning bolt
  CalendarIcon,          // Lịch ngày / Calendar
  ClockIcon,             // Đồng hồ / Clock
  UserIcon,              // Tài khoản người dùng / User profile
  KeyIcon,               // Đăng nhập mật mã / Key
  LogoutIcon,            // Đăng xuất / Logout
  SlidersIcon,           // Bảng điều khiển admin / Sliders
  CheckIcon,             // Dấu tích xác nhận / Checkmark
  ChevronRightIcon,      // Mũi tên chuyển tiếp / Chevron right
  BrandShuttlecockIcon,  // Quả cầu lông thương hiệu / Brand badge icon
  TrendDownIcon,         // Mũi tên giảm giá / Trend down
  TrendUpIcon,           // Mũi tên tăng giá / Trend up
  TicketIcon,            // Vé đặt sân / Ticket
  PlusIcon,              // Thêm mới / Plus
  EditIcon,              // Chỉnh sửa / Pencil
  TrashIcon,             // Xóa bỏ / Trash bin
  InfoIcon,              // Xem chi tiết / Info circle
  CloseIcon,             // Đóng hộp thoại / Close X
  LockIcon,              // Khóa khung giờ / Lock
} from './icons';
```

### Usage Guidelines
1. Pass `size` (default `16` or `18`) and optional `className` for coloring (e.g. `className="meta-pin-icon"`).
2. **Never insert raw Unicode emoji** (e.g. 🏸, 📍, ⚡, 📅, ❌) into buttons or table headers.

---

## 4. Button & Interactive Action Variants

### Standard Button Classes
```html
<!-- Primary Brand Button (Green fill) -->
<button type="button" class="btn-primary">
  Lưu thay đổi
</button>

<!-- Secondary Neutral Button (White surface + border) -->
<button type="button" class="btn-secondary">
  Hủy bỏ
</button>

<!-- Danger Button (Soft red fill + red text) -->
<button type="button" class="btn-danger">
  Xóa điểm sân
</button>

<!-- Quick Action Button (Court-50 wash + Zap icon) -->
<button type="button" class="btn-quick-fill">
  <ZapIcon size={14} /> Áp dụng nhanh
</button>

<!-- Compact Card / Row Action Buttons -->
<button type="button" class="btn-card-action btn-action-primary">
  <EditIcon size={13} /> Sửa
</button>
<button type="button" class="btn-card-action btn-action-danger">
  <TrashIcon size={13} /> Xóa
</button>
```

### Inverted Primary in Booking Bar
In dark surfaces like `.booking-bar` (which has a deep green gradient), `.btn-primary` automatically inverts to a crisp white pill with dark text:
```css
.booking-bar .btn-primary {
  background: #ffffff;
  color: var(--court-900);
  border-color: #ffffff;
  padding: 10px 18px;
  font-weight: 700;
}
```

---

## 5. Navigation & Tab Systems

### A. Header Navigation (`.nav`)
Luxury glassmorphic capsule bar sitting inside the deep court green top banner.
```html
<nav class="nav">
  <button type="button" class="active">
    <CourtIcon size={16} /> Đặt sân
  </button>
  <button type="button">
    <TicketIcon size={16} /> Đơn của tôi
  </button>
  <button type="button">
    <SlidersIcon size={16} /> Quản trị
  </button>
</nav>
```

### B. Admin Segmented Tabs (`.admin-main-tabs`)
Executive segmented controller with gradient active fill and count badges.
```html
<div class="admin-main-tabs">
  <button type="button" class="admin-main-tab-btn active">
    <span class="tab-icon"><CourtIcon size={16} /></span>
    <span>Danh sách Sân</span>
    <span class="tab-count-badge">8</span>
  </button>
  <button type="button" class="admin-main-tab-btn">
    <span class="tab-icon"><ClusterIcon size={16} /></span>
    <span>Điểm sân</span>
    <span class="tab-count-badge">2</span>
  </button>
</div>
```

### C. Filter Capsule Strip (`.cluster-tabs`)
Used for quick venue filtering on the schedule view.
```html
<div class="cluster-tabs">
  <button type="button" class="active">Tất cả điểm sân (8 sân)</button>
  <button type="button">Sân Cầu Lông Số 1 (4 sân)</button>
  <button type="button">Sân Cầu Lông Số 2 (4 sân)</button>
</div>
```

---

## 6. Interactive Schedule Matrix & Slot State Palette

The booking matrix displays courts along the Y-axis and 16 operational hours (06:00 – 22:00) along the X-axis.

### Sticky Column Rules
- The leftmost column (`.sticky-col`) contains the court name, location detail, and reference price. It MUST stay fixed during horizontal scrolling:
```css
.sticky-col {
  position: sticky;
  left: 0;
  z-index: 2;
  min-width: 215px;
}
.schedule-table thead .sticky-col {
  background: var(--court-900);
}
.schedule-table tbody .sticky-col {
  background: #fbfdfc;
  border-right: 1.5px solid var(--border-strong);
}
```
- Venue separator headers (`.cluster-group-header`) must also stay pinned to the left:
```css
.cluster-group-header {
  position: sticky;
  left: 0;
  z-index: 1;
}
```

### Four Primary Slot States
```html
<!-- 1. Free / Available (Soft green, interactive) -->
<button type="button" class="slot-btn slot-free">
  <span class="slot-main-text">70k</span>
  <!-- Optional Corner Trend Badge -->
  <span class="slot-corner-badge slot-corner-down" title="Giảm so với giá gốc">
    <TrendDownIcon size={8} />
  </span>
</button>

<!-- 2. Selected (Deep court green, active) -->
<button type="button" class="slot-btn slot-selected">
  <span class="slot-main-text">70k</span>
</button>

<!-- 3. Booked / Kín (Pale red, disabled) -->
<button type="button" class="slot-btn slot-booked" disabled>
  <span class="slot-main-text">Kín</span>
</button>

<!-- 4. Disabled / Khóa / Bảo trì / Quá giờ (Neutral gray, disabled) -->
<button type="button" class="slot-btn slot-disabled" disabled>
  <!-- Displays 'BT' for Maintenance, '—' for Past hours, 'Khóa' for locked slots -->
  <span class="slot-main-text">Khóa</span>
</button>
```

---

## 7. Venue Accordion & Court Slot Pricing Layout

When managing venues and court pricing in the Admin section, use the accordion pattern to keep the view clean and compact:

```html
<div class="venue-accordion-list">
  <div class="venue-accordion-item is-expanded">
    <!-- Header with rotating chevron -->
    <div class="venue-accordion-header" onClick={toggleExpand}>
      <div class="venue-accordion-title-group">
        <span class="venue-accordion-chevron is-open">
          <ChevronRightIcon size={14} />
        </span>
        <span class="venue-accordion-name">Điểm Sân Cầu Lông Số 1</span>
        <span class="cluster-count-pill">4 sân</span>
      </div>
      <div class="venue-accordion-actions">
        <button class="btn-card-action">Sửa</button>
      </div>
    </div>

    <!-- Accordion Expanded Body -->
    <div class="venue-accordion-content">
      <div class="venue-accordion-meta-bar">
        <span class="meta-address"><MapPinIcon size={14} /> 123 Đường Cầu Lông</span>
        <span class="meta-desc">Khu liên hợp thể thao</span>
      </div>

      <!-- Court item card with 16-slot pricing grid -->
      <div class="court-cards-list">
        <div class="court-item-card">
          <div class="court-item-header">
            <div class="court-item-title-row">
              <strong class="court-item-name">Sân 1</strong>
              <span class="court-item-ref-price">Giá gốc: 70.000đ/h</span>
            </div>
            <div class="court-item-actions">
              <button class="btn-card-action">Chỉnh sửa</button>
            </div>
          </div>

          <!-- 16-slot hourly strip -->
          <div class="court-hourly-section">
            <div class="court-slots-grid">
              <div class="court-slot-pill slot-trend-down">
                <span class="court-slot-hour">06h</span>
                <span class="court-slot-price">60k</span>
                <span class="court-slot-indicator down">↓</span>
              </div>
              <div class="court-slot-pill slot-disabled">
                <span class="court-slot-hour">12h</span>
                <span class="court-slot-price">Khóa</span>
                <span class="court-slot-indicator lock"><LockIcon size={10} /></span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
```

---

## 8. Modals & Dialog Architecture

Modals are centered in the viewport with a blurred dark-green scrim.

```html
<div class="modal-backdrop" onClick={onClose}>
  <div class="modal-dialog" onClick={(e) => e.stopPropagation()}>
    <!-- Modal Header -->
    <div class="modal-header">
      <div class="modal-header-title">
        <ClusterIcon size={18} />
        <h3>Thêm Điểm Sân Mới</h3>
      </div>
      <button type="button" class="btn-modal-close" onClick={onClose}>
        <CloseIcon size={16} />
      </button>
    </div>

    <!-- Modal Body -->
    <form class="modal-body">
      <div class="field">
        <label>Tên điểm sân</label>
        <input type="text" placeholder="Ví dụ: Điểm Sân Cầu Giấy" required />
      </div>
      <div class="field">
        <label>Địa chỉ</label>
        <input type="text" placeholder="Số nhà, tên đường..." required />
      </div>
    </form>

    <!-- Modal Footer -->
    <div class="modal-footer">
      <button type="button" class="btn-secondary" onClick={onClose}>Hủy</button>
      <button type="button" class="btn-primary">Tạo điểm sân</button>
    </div>
  </div>
</div>
```

---

## 9. Multi-Court Sticky Confirmation Bar

When a customer selects hours across one or multiple courts, `.booking-bar` appears at the bottom of the schedule:

```html
<div class="booking-bar">
  <div class="booking-bar-details">
    <div class="booking-bar-header">
      <span>Đang chọn <strong>3 khung giờ</strong> trên <strong>2 sân</strong></span>
      <button type="button" class="btn-clear-selection">Xóa chọn</button>
    </div>
    <div class="booking-selected-list">
      <div class="booking-selected-item">
        <span><strong>Sân 1</strong> (07:00–09:00: 140.000đ)</span>
        <button type="button" class="btn-remove-court">×</button>
      </div>
    </div>
  </div>

  <div class="booking-bar-actions">
    <div class="booking-total-box">
      <span class="muted">Tổng cộng:</span>
      <div class="grand-total-text"><strong>210.000đ</strong></div>
    </div>
    <button type="button" class="btn-primary">Xác nhận đặt sân</button>
  </div>
</div>
```

---

## 10. Shimmer Loading & Tabular Numerics

### Tabular Numerics
To prevent visual jitter when prices change or when tables re-render, always apply tabular numerals:
```css
font-variant-numeric: tabular-nums;
```

### Shimmer Skeletons
Use `.skeleton-box` with pre-defined utility sizes to preserve layout geometry during data loading:
- `.skeleton-stat` (120px × 22px)
- `.skeleton-pill` (132px × 33px)
- `.skeleton-slot` (68px × 42px)
- `.skeleton-cell-md` (96px × 18px)

Skeleton animation smoothly sweeps a 1.4s linear gradient and automatically shuts off under `@media (prefers-reduced-motion: reduce)`.

---

## 11. Pre-Commit Review Checklist

Before finishing any task touching `frontend/src/*`, verify:
1. **Terminology**: Only **"Điểm sân"** and **"Sân"** are used. Zero instances of "Cụm sân" or "Sân con".
2. **Tokens**: Surfaces use `var(--court-*)`, `var(--bg-*)`, and `var(--border-*)`. No arbitrary hardcoded colors.
3. **Icons**: All icons are imported from `frontend/src/components/icons.tsx`. Zero Unicode emoji used as icons.
4. **Sticky Table**: `.sticky-col` is anchored with `position: sticky; left: 0; z-index: 2` with background color set to prevent transparent text overlap.
5. **Slot States**: Slot buttons correctly reflect `.slot-free`, `.slot-selected`, `.slot-booked`, and `.slot-disabled` ("BT", "—", or "Khóa").
6. **Numerics**: Prices and times include `font-variant-numeric: tabular-nums`.
7. **Accessibility**: All icon buttons carry descriptive `aria-label` or `title` text.
8. **TypeScript**: Run `npm run typecheck` or verify clean compilation with no type errors.
