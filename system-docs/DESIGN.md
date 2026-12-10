# Design System & UI/UX Specification

> **Stack:** Tailwind CSS `3.4.17` · shadcn/ui (Radix UI Primitives) · Lucide Icons · Custom CSS Glassmorphism (`src/index.css`, `tailwind.config.ts`)

---

## 1. Visual Identity & Theme Tokens

MY HUB uses a **dark-first, neon-accented telemetry terminal aesthetic** (`darkMode: ["class"]` in `tailwind.config.ts`; `:root` and `.dark` in `src/index.css` share the same dark palette).

### Core Palette (`src/index.css`)
| Token | HSL Value | Role / Tailwind Alias |
| :--- | :--- | :--- |
| `--background` | `220 20% 4%` | Deep obsidian canvas (`bg-background`, `aura-dark`) |
| `--foreground` | `0 0% 95%` | Primary text (`text-foreground`) |
| `--card` | `220 20% 6%` | Card surface (`bg-card`) |
| `--popover` | `220 20% 8%` | Popover/dropdown surface |
| `--primary` | `145 90% 45%` | Neon Green primary CTA & active accents (`aura-green`) |
| `--primary-foreground` | `0 0% 0%` | High-contrast black text on primary fills |
| `--secondary` | `220 15% 12%` | Secondary buttons & elevated surfaces |
| `--muted` / `--muted-foreground` | `220 15% 12%` / `220 10% 55%` | Subdued containers & secondary labels |
| `--accent` | `185 85% 45%` | Cyan accent |
| `--destructive` | `0 75% 55%` | Error / reject / damage alerts |
| `--warning` | `45 95% 55%` | Amber warning states |
| `--success` | `145 90% 45%` | Approved / delivered / online indicators |
| `--info` | `210 90% 55%` | Informational badges |
| `--border` | `220 15% 15%` | Hairline borders (`aura-border`) |
| `--input` | `220 20% 10%` | Form field background |
| `--ring` | `145 90% 45%` | Focus ring |
| `--radius` | `0.875rem` | Base corner radius (`14px`) |

### Extended & Chart Tokens
- **Glassmorphism:** `--glass-bg: 220 20% 8%`, `--glass-border: 145 60% 30%`, `--glass-glow: 145 90% 45%`
- **Sidebar:** `--sidebar-background: 220 20% 5%`, `--sidebar-foreground: 0 0% 90%`, `--sidebar-primary: 145 90% 45%`, `--sidebar-accent: 220 15% 12%`, `--sidebar-border: 220 15% 15%`
- **Extended Accents & Recharts:** `--cyan` (`185 85% 50%`), `--purple` (`280 80% 55%`), `--rose` (`350 85% 55%`), `--amber` (`45 95% 55%`), `--teal` (`175 80% 45%`), `--blue` (`210 90% 55%`), and `--chart-1` through `--chart-6`.
- **Dynamic Display Brightness:** `--brightness` CSS variable (default `1`, adjustable `0.7`–`1.3` via `useBrightness.tsx`, persisted in `localStorage` `'aura-vtc-brightness'`, applied via `body { filter: brightness(var(--brightness, 1)); }`).

---

## 2. Typography & Viewport Rules

- **Font Stack:** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` (`tailwind.config.ts`, `src/index.css`).
- **Fluid Headings (`tailwind.config.ts`):**
  - `heading-1`: `clamp(1.75rem, 5vw, 2.5rem)` (`lineHeight: 1.2`, `fontWeight: 700`)
  - `heading-2`: `clamp(1.5rem, 4vw, 2rem)` (`lineHeight: 1.3`, `fontWeight: 600`)
  - `heading-3`: `clamp(1.25rem, 3vw, 1.5rem)` (`lineHeight: 1.4`, `fontWeight: 600`)
- **Viewport & Desktop Shell Behavior (`src/index.css`):**
  - `body` sets `overscroll-behavior: none; overflow: hidden; height: 100vh; width: 100vw;` with `env(safe-area-inset-*)` padding so scrolling occurs inside `<AppLayout>` rather than the frameless native window.
  - Touch/click ergonomics: `button, a, [role="button"]` enforce `min-height: 44px`, with `36px` exception for `.btn-sm` / `[data-size="sm"]`.

---

## 3. Custom Utility Classes & Animations

Defined in `src/index.css` and `tailwind.config.ts`:
- **Surfaces:** `.glass-card`, `.glass-card-hover`, `.glass-card-neon` (`backdrop-filter: blur(24px) saturate(180%)`), `.glass-input`
- **Metric Cards:** `.stat-card`, `.stat-card-cyan`, `.stat-card-purple`, `.stat-card-amber`, `.stat-card-rose`
- **Neon & Text Effects:** `.neon-glow`, `.neon-text`, `.neon-pulse`, `.gradient-text`, `.gradient-text-warm`, `.gradient-text-cool`
- **Icon Containers:** `.icon-bg-green`, `.icon-bg-cyan`, `.icon-bg-purple`, `.icon-bg-amber`, `.icon-bg-rose`, `.icon-bg-blue`
- **Shadows:** `shadow-neon`, `shadow-neon-lg`, `shadow-glass`, `shadow-glass-hover`
- **Animations:** `glow-pulse`, `fade-in`, `fade-in-up`, `slide-in-right`, `slide-up`, `shimmer`
- **Custom Controls:** `src/components/ui/UiverseSwitch.{tsx,css}` (tactile overlay switch) and `src/components/ui/LiquidRadio.{tsx,css}` (metric/imperial unit selector).

---

## 4. Application Chrome & Layout Architecture

### Frameless Window & Custom Titlebar (`src/components/Titlebar.tsx`, `src/App.tsx`)
- `src-tauri/tauri.conf.json` disables native OS decorations (`"decorations": false`, `"transparent": true`).
- `MainShell` renders `<Titlebar />` fixed at `top-0` (`h-10`, `z-[1000]`) for all routes except `/overlay-window`.
- `Titlebar` provides `data-tauri-drag-region`, double-click maximize toggle, live status indicator (`"Meth Terminal Active"`), and minimize / maximize / close controls via `getCurrentWebviewWindow()`. Maximized state applies `document.body.style.padding = "6px"`.

### AppLayout Shell (`src/components/layout/AppLayout.tsx`)
- Fixed left sidebar (`w-64 sm:w-72`, offset `top-10`), collapsible on screens `< lg` via a floating menu button.
- Sidebar header: `"METH VTC Hub"` / `"Fleet Management"`.
- User card: avatar (`avatarStorage` / `profiles.avatar_url`), username, primary role badge, and `"Pending Approval"` badge if `!isApproved`.
- Role-filtered navigation links, sticky version-mismatch update banner (`dbVersion && appVersion !== dbVersion`), scrollable main content area (`max-w-7xl mx-auto`), pinned footer, and `<UpdateAnnouncementModal />`.

---

## 5. HUD Overlay Visual Design (`src/pages/OverlayWindow.tsx`, `src/components/overlay/`)

- **Transparent Canvas:** `OverlayWindow.tsx` forces `document.documentElement` and `document.body` background to `transparent` and `padding: 0px`.
- **Single-Line Compact Pills:** All 8 widgets (`SessionWidget`, `TelemetryWidget`, `IndicatorsWidget`, `JobWidget`, `FuelWidget`, `ConditionWidget`, `NavigationWidget`, `NotificationsWidget`) render as compact horizontal dark glass pills (`h-7` or `h-8`, `rounded-lg border border-white/10 shadow-md`) with inline `backgroundColor: rgba(9, 14, 23, opacity)` controlled by `useOverlayConfig`.
- **Positioning & Scaling:** Percentage-based coordinates (`left: x%`, `top: y%`, `transform: scale(scale)`).
- **Edit Mode Affordances:** Draggable floating `HUD Editor` pill toolbar (scale `-`/`+`, `Reset`, white `Save & Exit [Esc]`, `Close`), `pointer-events-auto`, cyan hover ring, and `GripHorizontal` drag handles. Live driving mode switches to `pointer-events-none`.

---

## 6. Known Styling Debt

- A few components reference unconfigured Tailwind class names not defined in `tailwind.config.ts` (e.g. `bg-aura-card`, `bg-aura-gray`, `bg-aura-blue`, `neon` in `Overlay.tsx`, `main.tsx`, `Announcements.tsx`, and `AppLayout.tsx`). Replacing these with standard theme tokens (`bg-card`, `bg-secondary`, `shadow-neon`) is tracked in [PLAN.md](./PLAN.md).
