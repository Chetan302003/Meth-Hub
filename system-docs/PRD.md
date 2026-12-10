# Product Requirements Document (PRD) — MY HUB (METH VTC Hub)

> **Version:** 1.2.0 (`package.json`, `src-tauri/tauri.conf.json`, `updater.json`)
> **Repository:** `e:\HUB\methvtchub\methvtchub` (`Chetan302003/Meth-Hub`)
> **Target Simulator:** Euro Truck Simulator 2 (ETS2) / American Truck Simulator (ATS) via TruckersMP & TrucklineMP

---

## 1. Product Vision & Goals

**MY HUB** (internally **METH VTC Hub**) is a Windows desktop application and fleet operations portal built with **Tauri v2**, **React 18**, **Rust**, and **Supabase**. It unifies:

1. **Automated Simulator Telemetry & Job Logging:** Zero-manual-effort tracking of truck, trailer, cargo, odometer distance, fuel consumption, tolls/ferry expenses, granular damage, and ETS2 Coaches DLC passenger jobs via a native C++ SDK DLL (`myhub_telemetry.dll`) and Windows shared memory (`Local\AuraHubTelemetry`).
2. **Offline-First Reliability:** Local SQLite persistence (`sqlite:meth_logs.db`) guarantees no completed or cancelled delivery is lost when drivers disconnect or run offline, with automated background synchronization to Supabase.
3. **In-Game Transparent HUD Overlay:** An always-on-top, click-through, customizable desktop overlay (`#/overlay-window`) that snaps to the simulator's client rectangle and auto-hides when paused or unfocused.
4. **VTC Fleet Intelligence & Community Operations:** Fleet-wide KPIs, leaderboards, cargo/route analytics, internal + TruckersMP + TrucklineMP event calendars, Markdown announcements, Discord Rich Presence & Webhooks, and multi-tier role-based administration.

---

## 2. User Personas & Role Tiers

Defined in `public.app_role` (`supabase/migrations/20260107143424_bd7db201-fb7c-4de6-bddf-b12737ab570d.sql`):

| Role | Primary Responsibilities |
| :--- | :--- |
| `driver` | Default post-signup role. Once approved (`approval_status = 'approved'`), logs jobs (manual & auto-telemetry), uses HUD overlay, RSVPs to events, sets reminders, views personal/fleet stats. |
| `media` | Staff-level UI visibility (`isStaff` in `useAuth.tsx`), event management access in UI. |
| `event_team` | Creates/edits/deletes internal `vtc_events` and broadcasts realtime event alerts (`Events.tsx`). *(Note: DB `is_staff()` excludes `event_team`/`media` unless updated — see [AUTH.md](./AUTH.md)).* |
| `hr` | Approves/rejects pending drivers, edits profiles/roles/passwords via `manage-user`, views auth audit logs. |
| `management` | Publishes/edits/deletes Markdown announcements, views auth + admin `system_logs`, shares fleet intelligence. |
| `founder` / `superadmin` | Full operational administration across HR, announcements, events, and user management (`superadmin` excluded from `system_logs` RLS in migration 3). |
| `developer` | Full system access including `DeveloperPanel`: runtime `vtc_config`, `app_settings.version` releases, `delete_old_system_logs`, DevTools trigger, health & telemetry diagnostics. |

---

## 3. Core Functional Requirements

### FR-1: Authentication & Driver Onboarding
- Email/password sign-up (`Auth.tsx`, `useAuth.tsx`) with optional TruckersMP ID that fetches and saves the player's avatar.
- Automatic creation of `profiles` (`approval_status = 'pending'`) and default `'driver'` row in `user_roles` via `handle_new_user` DB trigger.
- Pending users may sign in and view `/dashboard`, where a pending-approval banner informs them that job logging and certain data views require staff approval.
- Offline session continuity: when `navigator.onLine` is `false`, `useAuth` preserves cached session data stored in `tauriStorage` (AppLocalData JSON) or `localStorage`.

### FR-2: Native Telemetry & Automated Job Lifecycle
- One-click installation of `myhub_telemetry.dll` and `bus_offsets.ini` into `<GameDir>\bin\win_x64\plugins\` from `TelemetryPanel.tsx` (via `install_telemetry_plugin` Rust command) or `Settings.tsx`.
- Poll `Local\AuraHubTelemetry` (v6 & v7, 4856-byte `AuraTelemetryRaw`) at `100ms` connected / `2000ms` disconnected / `5000ms` error.
- Track active jobs via odometer delta (filtering `>= 50 km` teleport jumps), fuel delta, ferry/train expenses, reconnect flags (`had_reconnect`, `reconnect_count`, `used_ferry`), and Coaches DLC passenger telemetry (`BusJobInfo`).
- Detect completion, cancellation, and TruckersMP dropped-job heuristics (`>= 90%` planned distance or ferry/teleport on sudden disappearance after `3000ms`).
- Persist finished jobs to local SQLite (`job_logs_queue`) immediately and sync to Supabase `job_logs` (`onConflict: 'id'`).

### FR-3: Manual Job Logging & Fleet Analytics
- Approved drivers can manually submit or pre-fill (`location.state.telemetryData`) deliveries in `/log-job` (`LogJob.tsx`) with Zod validation and optimistic React Query updates.
- `/my-stats` displays lifetime KPIs, 7-day distance/income `ComposedChart`, damage history, and recent deliveries (up to 50).
- `/fleet` (`FleetOverview.tsx`) aggregates delivered jobs from Supabase (1000-row paginated) merged/deduplicated with local SQLite unsynced jobs, presenting 5 analytics tabs (All Charts, Monthly Performance, Distance Trend, Cargo Distribution, Popular Routes) and P&L summary.

### FR-4: In-Game HUD Overlay
- Separate transparent always-on-top Tauri window (`overlay` -> `#/overlay-window`) controlled from `/overlay` (`Overlay.tsx`) and `overlay.rs`.
- 8 configurable widgets (`session`, `telemetry`, `indicators`, `job`, `fuel`, `condition`, `navigation`, `notifications`) with global scale (`0.6`–`1.6`), glass opacity (`0.2`–`1.0`), metric/imperial units, JSON import/export, and draggable HUD Edit Mode (`Esc` or `Ctrl+Shift+O` to exit).
- Live driving mode automatically activates click-through (`set_ignore_cursor_events(true)`), aligns to the game window client rect (`Prism3D` or foreground title match), and hides when paused or unfocused.

### FR-5: Events, Calendar & Notifications
- Unified feed (`useCombinedEventsQuery`) merging Supabase `vtc_events`, TruckersMP VTC/attending events, and TrucklineMP VTC events.
- Staff can create/edit/delete internal events and send realtime `'event-alert'` broadcasts.
- Drivers can RSVP (`event_participants`), set local reminders (30/15/5/1 min native notifications), and export `.ics` files from `/calendar`.

### FR-6: Rich Presence, Announcements & Operations
- Discord Rich Presence (`rpc.rs`, `useDiscordRpc.tsx`) updates every `15s` with menu, free-roam, or active cargo/route state.
- Discord Webhook (`src/lib/discord.ts` and `discord-stats-share` Edge Function) posts job start/completion and fleet ranking embeds.
- Announcements CRUD with Markdown (`MarkdownEditor` / `MarkdownView`), priority badges, and Dashboard preview.
- Auto-updater (`useAutoUpdater.tsx`) checks GitHub `updater.json`, prompts for download/install/relaunch, and displays Markdown release notes via `UpdateAnnouncementModal`.

---

## 4. Non-Functional Requirements

- **Desktop Performance:** `100ms` telemetry polling and `200ms` overlay rect sync without blocking the React UI thread; system close button minimizes to tray (`meth-tray`) to keep background telemetry/RPC running.
- **Security & Access Control:** Supabase Row-Level Security (RLS) on all 8 tables; Tauri CSP & capability allowlists (`src-tauri/capabilities/default.json`); non-secret client keys via `VITE_*` and privileged actions via `SUPABASE_SERVICE_ROLE_KEY` in Edge Functions.
- **Observability:** Sentry (`@sentry/react`) error boundary + breadcrumbs, Aptabase (`@aptabase/tauri`) event telemetry, `tauri-plugin-log` file/stdout/webview logging, and 2-day rolling `system_logs` cleanup via `pg_cron`.

---

## 5. Planned / Out-of-Current-Release Initiatives

Documented in `e:\HUB\methvtchub\docs\` (not yet wired into the running application):
- **Live Map Radar:** Adaptive `2s–8s` Supabase Realtime Broadcast fleet map with Leaflet (`L.CRS.Simple`) and Cloudflare R2 map tiles (`PRD-LIVE-MAP-RADAR.md`, `STAGED-IMPLEMENTATION-PLAN.md`).
- **Coaches Route Helper:** Live ETA (`local_scale`), schedule delay indicator, and passenger satisfaction widget (`COACHES-ROUTE-HELPER-FEASIBILITY-REPORT.md`).
- **Convoy Route Planner:** `ConvoyRoutePlanner.tsx` exists in `src/components/route-planner/` (with optional Mapbox GL JS integration) but is not currently mounted on any route.
