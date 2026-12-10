# Feature Inventory

This document maps every user-facing and internal feature in **MY HUB v1.2.0** to its source files, routes, and operational status.

---

## 1. Navigation & Route Matrix (`src/App.tsx`, `src/components/layout/AppLayout.tsx`)

| Feature / Page | Route | Access Scope | Implementation | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Authentication & Recovery** | `/auth` | Public (`AuthRoute`) | `src/pages/Auth.tsx`, `src/hooks/useAuth.tsx` | Implemented |
| **Fleet Dashboard** | `/dashboard` | Authenticated (`ProtectedRoute`) | `src/pages/Dashboard.tsx` | Implemented |
| **Fleet Analytics Overview** | `/fleet` | Authenticated | `src/pages/FleetOverview.tsx`, `src/hooks/useFleetStats.tsx` | Implemented |
| **Personal Statistics** | `/my-stats` | Authenticated | `src/pages/MyStats.tsx` | Implemented |
| **Manual Job Logger** | `/log-job` | Authenticated + Approved UI gate | `src/pages/LogJob.tsx` | Implemented |
| **Live Telemetry Console** | `/telemetry` | Authenticated | `src/pages/Telemetry.tsx`, `TelemetryPanel.tsx` | Implemented |
| **Events & Convoy Hub** | `/events` | Authenticated (CRUD: `isStaff`) | `src/pages/Events.tsx`, `useCombinedEvents.ts` | Implemented |
| **VTC Calendar & .ICS Export** | `/calendar` | Authenticated | `src/pages/Calendar.tsx`, `useEventReminders.tsx` | Implemented |
| **HUD Studio (Overlay Control)** | `/overlay` | Authenticated | `src/pages/Overlay.tsx`, `useOverlayConfig.ts` | Implemented (WIP uncommitted) |
| **Transparent HUD Overlay Window** | `/overlay-window` | Standalone Tauri Window | `src/pages/OverlayWindow.tsx`, `OverlayCanvas.tsx` | Implemented (WIP uncommitted) |
| **User & Role Management** | `/users` | `developer`, `superadmin`, `founder`, `hr` | `src/pages/UserManagement.tsx`, `manage-user` | Implemented |
| **Announcements Manager** | `/announcements` | `developer`, `superadmin`, `founder`, `management` | `src/pages/Announcements.tsx`, `MarkdownEditor.tsx` | Implemented |
| **System Audit Logs** | `/logs` | `developer`, `superadmin`, `founder`, `management` (+ HR tab) | `src/pages/SystemLogs.tsx` | Implemented |
| **Developer Control Panel** | `/developer` | `developer` only | `src/pages/DeveloperPanel.tsx`, `PlayerStats.tsx` | Implemented |
| **User & App Settings** | `/settings` | Authenticated | `src/pages/Settings.tsx`, `avatarStorage.ts` | Implemented |
| **Raw Telemetry Debug View** | *(unrouted)* | — | `src/pages/DebugTelemetry.tsx` | Unrouted utility |
| **Placeholder Index** | *(unrouted)* | — | `src/pages/Index.tsx` | Unused |
| **Convoy Route Planner** | *(unrouted)* | — | `src/components/route-planner/ConvoyRoutePlanner.tsx` | Component exists, unmounted |

---

## 2. Core Feature Breakdown

### 2.1 Titan Omega Telemetry & Auto-Job Logger
- **186-channel shared-memory stream** (`src-tauri/src/telemetry.rs`, `useTelemetry.tsx`): speed, RPM, gear, cruise control, fuel/range/avg consumption, engine/transmission/chassis/wheels/trailer/cargo wear, temperatures, air/oil pressure, lights, inputs, and job metadata.
- **Coaches DLC Bus Support:** Detects `bus_job_active == 1`, `bus.valid == 1`, or `"Passengers"` cargo, exposing `BusJobInfo` (operator, route, stop names, timestamps, entering/leaving passengers, calculated mass `pax * 75 kg`, satisfaction).
- **Auto-Job Lifecycle (`useAutoJobLogger` + `TelemetryContext.tsx`):**
  - Assigns UUID `jobId`, tracks real driven odometer distance (ignoring `>= 50 km` teleport jumps), tracks ferry/train expenses & `used_ferry`, records `had_reconnect` / `reconnect_count`, and handles TruckersMP dropped-job completion heuristics.
  - Queues completed/cancelled jobs to SQLite `job_logs_queue` and syncs to Supabase `job_logs`.
- **One-Click Plugin Installer:** Copies `myhub_telemetry.dll` and `bus_offsets.ini` into ETS2 `bin\win_x64\plugins\` (`TelemetryPanel.tsx` via Rust `install_telemetry_plugin`, or `Settings.tsx` via `@tauri-apps/plugin-fs`).

### 2.2 In-Game HUD Overlay (`Overlay.tsx` + `OverlayWindow.tsx`)
- **8 Modular Widgets** under `src/components/overlay/widgets/`:
  1. `SessionWidget` — Session/connection/clock summary
  2. `TelemetryWidget` — Speed, RPM, gear, speed limit, cruise control
  3. `IndicatorsWidget` — Blinkers, headlights, high beams, beacons, parking brake, retarder
  4. `JobWidget` — Active cargo, origin → destination, progress/ETA
  5. `FuelWidget` — Fuel level, capacity, estimated range, average consumption
  6. `ConditionWidget` — Truck & trailer wear bars
  7. `NavigationWidget` — Next limit & route distance/time
  8. `NotificationsWidget` — Live alerts/warnings
- **Controls:** Global scale (`0.6`–`1.6`), glass opacity (`0.2`–`1.0`), metric/imperial units, JSON layout export/import, live `mockTelemetryData` preview when game is closed, and `Esc` / `Ctrl+Shift+O` hotkey exit.

### 2.3 Fleet & Driver Analytics
- **Dashboard (`Dashboard.tsx`):** Top 3 active Markdown announcements, 4 fleet KPIs, `FeaturedEventsCarousel`, Weekly Distance `AreaChart` & Revenue `BarChart`, personal 4 `MiniStat`s, Top Drivers leaderboard, and background SQLite sync (`30s`) + presence heartbeat (`3m`).
- **Fleet Overview (`FleetOverview.tsx`):** Paginated Supabase query (`1000` rows/batch) merged with unsynced local SQLite jobs; 5 analytics tabs including industry sector cargo classification and top route lanes.

### 2.4 Events, Calendar & Community Broadcasts
- **Multi-Source Aggregation (`useCombinedEvents.ts`):** Combines internal `vtc_events` + TruckersMP VTC/attending events + TrucklineMP VTC events (`useVtcConfig` runtime overrides).
- **Engagement:** Event RSVPs (`event_participants`), staff realtime `'event-alert'` push broadcasts, `30/15/5/1` minute desktop reminders (`usePushNotifications`, `useEventReminders`), and `.ics` file export (`Calendar.tsx`).

### 2.5 Desktop Integration & Operations
- **Discord Rich Presence (`useDiscordRpc.tsx`)** + **Job/Leaderboard Webhooks** (`discord.ts`, `discord-stats-share`).
- **System Tray (`meth-tray`)**: Minimizes on window close; Show/Quit menu.
- **Auto-Updater (`useAutoUpdater.tsx`)**: Checks GitHub `updater.json` 3s after launch and displays `UpdateAnnouncementModal` on version bump.
- **Developer Suite (`DeveloperPanel.tsx`)**: Remote version publishing (`app_settings.version`), runtime VTC ID/API config (`app_settings.vtc_config`), per-player drilldown (`PlayerStats.tsx`), health checks, log purge RPC, Sentry/Aptabase/notification test triggers, and DevTools opener.

---

## 3. Planned Roadmap Features (Docs Only, Not Yet Implemented)
- **Live Fleet Map Radar:** Real-time driver positions over ETS2/ATS tiles via Supabase Realtime Broadcast (`docs/PRD-LIVE-MAP-RADAR.md`, `docs/STAGED-IMPLEMENTATION-PLAN.md`).
- **Coaches Route Helper:** Dedicated coach ETA, delay status, and passenger satisfaction HUD (`docs/COACHES-ROUTE-HELPER-FEASIBILITY-REPORT.md`).
