# Project Memory & Context (`memory.md`)

> **Last Verified Against Codebase:** `2026-12-07`
> **Current Version:** `1.2.0` (`package.json`, `src-tauri/tauri.conf.json`, `updater.json`)
> **Git Branch:** `main` (`https://github.com/Chetan302003/Meth-Hub.git`)

---

## 1. Identity & Branding History

- **Origin:** Started as **meth Hub / meth VTC Hub** (migrated from `meth-Hub` repo per `MIGRATION_GUIDE.md` at `v1.0.6`).
- **Rebrand:** Renamed to **METH VTC Hub** and desktop product name **MY HUB** (`com.methvtc.hub`, `myhub_telemetry.dll`).
- **Legacy Identifiers Still in Code (Do Not Break):**
  - Windows shared memory name: `Local\AuraHubTelemetry` (`telemetry.rs`)
  - SQLite file name: `sqlite:meth_logs.db` (`useLocalDb.tsx`, `useFleetStats.tsx`)
  - Supabase Realtime broadcast channel: `'aura-broadcasts'` (`Events.tsx`, `useBroadcastListener.tsx`)
  - `localStorage` keys: `'aura-ui-settings'`, `'aura-vtc-brightness'`, legacy `'meth-event-reminders'`
  - Edge Function `tmp-player` User-Agent: `methVTCHub/1.0`
  - System tray ID: `meth-tray`; Titlebar label: `"Meth Terminal Active"`

---

## 2. Key Architectural Decisions

1. **Tauri v2 + `HashRouter`:** Replaced browser-only Vite hosting with Tauri v2 (`dist` frontend + Rust backend). Uses `HashRouter` (`#/overlay-window`, `#/dashboard`) so deep links resolve inside WebView2.
2. **Shared-Memory C++ DLL (`myhub_telemetry.dll`):** Chose direct Windows memory-mapped file polling (`Local\AuraHubTelemetry`, v6/v7) at `100ms` rather than UDP/HTTP telemetry servers, eliminating port conflicts and supporting 186 channels + Coaches DLC `BusTelemetryDataRaw`.
3. **Offline-First SQLite Queue:** `useAutoJobLogger` and `LogJob` write to `sqlite:meth_logs.db` (`job_logs_queue`) first or on network failure, using UUID primary keys (`crypto.randomUUID()`) and bidirectional `id` / `job_id` deduplication in `useFleetStats.tsx`.
4. **Dual-Window Transparent HUD:** Implemented `"overlay"` as a second Tauri window in `tauri.conf.json` synchronized via a `200ms` Rust Tokio loop (`overlay.rs`) + `localStorage` (`myhub-overlay-config-v2`) + Tauri events (`overlay-config-changed`).
5. **Runtime VTC Config Override:** `useVtcConfig.ts` stores VTC IDs and API toggles in `app_settings` (`key = 'vtc_config'`) so developers can switch TruckersMP/TrucklineMP IDs without rebuilding the desktop binary.

---

## 3. Known Technical Debt & Drift (Observed `2026-12-07`)

1. **Supabase Schema vs `types.ts` Drift:**
   - `job_logs` migrations 6–8 (`job_id`, `planned_distance_km`, `status`, truck/trailer/damage columns, `had_reconnect`, `reconnect_count`, `used_ferry`) are missing from `src/integrations/supabase/types.ts`.
   - `profiles.last_seen` and `profiles.is_online` exist in `types.ts`, `usePresence.ts`, and `App.tsx`, but have no SQL migration in `supabase/migrations/`.
2. **RBAC Role Matrix Mismatch:**
   - Frontend `useAuth.tsx` `isStaff` includes `'event_team'` and `'media'`, whereas DB `public.is_staff()` only checks `'developer' | 'superadmin' | 'founder' | 'management' | 'hr'`.
   - `public.system_logs` RLS (migration 3) limits access to `'developer' | 'founder' | 'management'`, excluding `'hr'` (even though `UserManagement.tsx` attempts client-side `system_logs` inserts as HR) and `'superadmin'`.
3. **Auth / Edge Function Security Risk:**
   - `supabase/functions/reset-password/index.ts` (`verify_jwt = false`) updates any user's password via `auth.admin.updateUserById` given only `{ email, password }` without email/OTP verification.
   - `supabase/functions/tmp-events/index.ts` is completely commented out; `supabase/functions/tmp-servers/index.ts` is deleted in the working tree.
4. **Env Var Naming Mismatch:**
   - `src/integrations/supabase/client.ts` reads `VITE_SUPABASE_PUBLISHABLE_KEY`, whereas `.env.example` documents `VITE_SUPABASE_ANON_KEY`.
5. **Unused / Unrouted Code & Tokens:**
   - `src/pages/Index.tsx`, `src/pages/DebugTelemetry.tsx`, and `src/components/route-planner/ConvoyRoutePlanner.tsx` are not wired into `App.tsx`.
   - `package.json` includes unused backend packages (`express`, `mongoose`, `cors`, `nodemon`).
   - `vite-plugin-pwa` is commented out in `vite.config.ts` for WebView2 compatibility.
   - Some components reference unconfigured Tailwind classes (`bg-aura-card`, `bg-aura-gray`, `bg-aura-blue`, `neon`).
6. **Zero Automated Tests:** No test runner (`vitest`, `jest`, `playwright`) or Rust `#[test]` suite exists yet.
