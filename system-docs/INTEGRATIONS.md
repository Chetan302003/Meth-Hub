# External & Native Integrations (`INTEGRATIONS.md`)

---

## 1. SCS Telemetry DLL & Windows Shared Memory

- **Files:** `src-tauri/resources/myhub_telemetry.dll`, `src-tauri/resources/bus_offsets.ini`, `src-tauri/src/telemetry.rs`, `src/hooks/useTelemetry.tsx`, `src/contexts/TelemetryContext.tsx`
- **Mechanism:**
  - `myhub_telemetry.dll` runs inside ETS2/ATS (`<GameDir>\bin\win_x64\plugins\`) and writes a packed C struct (`AuraTelemetryRaw`, `4856` bytes) to Windows named memory mapping `Local\AuraHubTelemetry`.
  - Rust opens `Local\AuraHubTelemetry` via `OpenFileMappingW` / `MapViewOfFile` + `VirtualQuery` (`SHARED_MEM_VERSION == 7`, with `v6` partial slice fallback).
  - Conversions performed in Rust: `speed` & `cruise_control_speed` (`* 3.6` m/s → km/h), `navigation_speed_limit` (`* 3.6` rounded), wear/damage fields (`* 100.0`).
  - **Coaches DLC Support:** Detects `bus_job_active == 1`, `bus.valid == 1`, or `"Passengers"` cargo; computes passenger weight as `pax * 75 kg`. `bus_offsets.ini` provides configurable `[bus]` pointer-chain keys (currently blank defaults).
- **Polling & Focus:** Frontend polls `get_telemetry_data` every `100ms` (connected), `2000ms` (disconnected), or `5000ms` (error). Rust checks foreground window titles (`euro truck simulator`, `american truck simulator`, `truckersmp`, `trucklinemp`).

---

## 2. Discord (Rich Presence & Webhooks)

### Discord Rich Presence (`src-tauri/src/rpc.rs`, `src/hooks/useDiscordRpc.tsx`)
- Uses `discord-rich-presence` (`DiscordIpcClient`) with hardcoded `DISCORD_CLIENT_ID = '1401447809852506142'`.
- Polls `set_discord_rpc` every `15000ms` displaying:
  - Connected in menu: `"Idling in Main Menu"` / `"Awaiting dispatch"`
  - Free roaming: `"Free Roaming"` / truck brand & model
  - Active job: `"Hauling <cargo>"` / `"<origin> ➡️ <destination>"`
- Automatically attempts one reconnect if `set_activity` fails.

### Discord Webhooks
- **Client Job Alerts (`src/lib/discord.ts`):** Posts `"METH Tracker"` embeds to `VITE_DISCORD_WEBHOOK_URL` on `job_started` and `job_completed` (up to 3 retries with `429` `Retry-After` or `attempt * 2000ms` backoff).
- **Fleet Stats Edge Function (`supabase/functions/discord-stats-share/index.ts`):** Queries `get_fleet_stats` & `get_leaderboard(5)` and posts two embeds to `DISCORD_WEBHOOK_URL`.

---

## 3. TruckersMP & TrucklineMP

Configured via `.env` defaults (`src/config/vtc.ts`) and runtime overrides in Supabase `app_settings` (`key = 'vtc_config'` via `src/hooks/useVtcConfig.ts`, cached in `localStorage` `'hub_vtc_config_cache_v2'`).

| Platform | Hook / Function | Endpoints Used | Notes |
| :--- | :--- | :--- | :--- |
| **TruckersMP** | `useTruckersMP.tsx`, `tmp-player`, `vtc-events` | `api.truckersmp.com/v2/player/{tmpId}`<br>`api.truckersmp.com/v2/vtc/{vtcId}/events`<br>`api.truckersmp.com/v2/vtc/{vtcId}/events/attending`<br>`truckersmp.com/user/{tmpId}/avatar` | Uses `tauriFetch`; caches avatars in `$APPLOCALDATA/avatars/{tmpId}.png`. |
| **TrucklineMP** | `useTrucklineMP.tsx` | `{TLMP_BASE_URL}/users/{handleOrId}`<br>`{TLMP_BASE_URL}/vtcs/{vtcId}/events` | Optional `Authorization: Bearer ${VITE_TLMP_API_KEY}`; caches avatars in `$APPLOCALDATA/avatars/tlmp_{safeName}.png`. `vtcAttendingEvents` & `servers` slots are currently `null`. |
| **Combined Feed** | `useCombinedEvents.ts` | Aggregates Supabase `vtc_events` + TMP + TLMP | Uses `Promise.allSettled` (`staleTime: 60_000`). |

---

## 4. Supabase (Cloud Backend & Realtime)

- **Project ID:** `kmaiqezwmmpmprpektvc` (`supabase/config.toml`).
- **Services Used:** Auth (`PKCE`, `tauriStorage`), PostgreSQL + RLS + RPCs, Edge Functions, Realtime Presence (`global-presence`), Realtime Broadcast (`aura-broadcasts` -> `'event-alert'`).

---

## 5. Observability, Auto-Updater & Native Desktop

| Integration | Implementation | Configuration / Behavior |
| :--- | :--- | :--- |
| **Sentry** | `src/main.tsx`, `vite.config.ts`, `useAuth.tsx`, `TelemetryContext.tsx` | Enabled when `VITE_SENTRY_DSN` is set; ignores `ipc.localhost`; wraps app in `Sentry.ErrorBoundary`; uploads sourcemaps if `SENTRY_AUTH_TOKEN` is set. |
| **Aptabase** | `src-tauri/src/lib.rs`, `src/lib/aptabase.ts`, `src/App.tsx` | Initialized in Rust with compile-time `VITE_APTABASE_APP_KEY`; tracks `rust_backend_started`, `page_viewed`, `app_updated`, `job_started`, `job_completed`, `job_cancelled`, `job_sync_failed`. |
| **Auto-Updater** | `src-tauri/tauri.conf.json`, `src/hooks/useAutoUpdater.tsx`, `updater.json` | Polls `https://raw.githubusercontent.com/Chetan302003/Meth-Hub/refs/heads/main/updater.json` 3s after mount; verifies minisign `pubkey`; downloads, installs, and calls `relaunch()`. |
| **Notifications** | `src/lib/tauri.ts`, `usePushNotifications.tsx`, `useEventReminders.tsx` | Polls every `60s` for `30/15/5/1` min event alerts; tries Rust `show_desktop_notification` -> `@tauri-apps/plugin-notification` -> browser `Notification`. |
| **NSIS Installer** | `src-tauri/installer_hooks.nsh` | Cleans legacy `METH VTC Hub` / `Aura VTC Hub` registry entries/shortcuts, creates `MY HUB` shortcuts, registers `AppUserModelId\com.methvtc.hub` for Windows toasts. |
| **Mapbox GL JS** | `src/components/route-planner/ConvoyRoutePlanner.tsx` | Optional `VITE_MAPBOX_TOKEN` for interactive convoy map & directions (component currently unmounted). |
