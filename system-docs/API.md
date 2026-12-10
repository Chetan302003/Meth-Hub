# APIs, IPC Commands & Edge Functions

This document catalogs every internal IPC command, Tauri event, Supabase RPC, Supabase Edge Function, Realtime channel, and external REST endpoint observed in the codebase.

---

## 1. Tauri IPC Commands (`src-tauri/src/lib.rs`)

Invoked from React via `@tauri-apps/api/core` (`invoke`):

| Command | Rust Handler | Arguments | Return Type | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `get_telemetry_data` | `telemetry::get_telemetry_data` | none | `Result<TelemetryData, String>` | Reads `Local\AuraHubTelemetry` (v6/v7), converts units, detects Coaches bus jobs. |
| `reset_telemetry_lock` | `lib::reset_telemetry_lock` | none | `()` | Resets `GAME_CLOSING` `AtomicBool` to `false`. |
| `open_devtools` | `lib::open_devtools` | `app: AppHandle` | `()` | Opens WebView DevTools on the `"main"` window. |
| `install_telemetry_plugin` | `lib::install_telemetry_plugin` | `custom_path: Option<String>` | `Result<String, String>` | Copies `myhub_telemetry.dll` + `bus_offsets.ini` to `<GameDir>\bin\win_x64\plugins`. Returns `"GAME_NOT_FOUND"` if default ETS2 path is absent. |
| `init_discord_rpc` | `rpc::init_discord_rpc` | `client_id: String` | `Result<(), String>` | Connects `DiscordIpcClient` and stores `client_id`. |
| `set_discord_rpc` | `rpc::set_discord_rpc` | `details, state_text, large_image_key, large_image_text, small_image_key, small_image_text` | `Result<(), String>` | Updates Discord Rich Presence with automatic 1-retry reconnect on failure. |
| `clear_discord_rpc` | `rpc::clear_discord_rpc` | none | `Result<(), String>` | Clears active Discord activity. |
| `show_desktop_notification` | `lib::show_desktop_notification` | `title: String, body: String` | `Result<(), String>` | Triggers native notification via `tauri-plugin-notification`. |
| `set_overlay_active_state` | `overlay::set_overlay_active_state` | `active: bool` | `()` | Toggles `OVERLAY_ACTIVE`, emits `overlay-active-changed`; disables edit mode when `false`. |
| `set_overlay_edit_mode_state` | `overlay::set_overlay_edit_mode_state` | `edit_mode?: bool, editMode?: bool` | `()` | Toggles `OVERLAY_EDIT_MODE`, enables `OVERLAY_ACTIVE` when `true`, emits `overlay-edit-mode-changed`. |
| `get_overlay_system_state` | `overlay::get_overlay_system_state` | none | `OverlayState` | Returns `{ active, editMode, gameFound, gameFocused, gamePaused, rect }`. |

- **Plugin Command:** `plugin:aptabase|track_event` invoked from `src/lib/aptabase.ts`.

### Tauri Cross-Window Events
| Event Name | Emitter | Listener | Payload |
| :--- | :--- | :--- | :--- |
| `overlay-active-changed` | `overlay.rs` | `overlayManager.ts` | `boolean` |
| `overlay-edit-mode-changed` | `overlay.rs` | `overlayManager.ts` | `boolean` |
| `overlay-config-changed` | `useOverlayConfig.ts` | `useOverlayConfig.ts` | `OverlayConfig` |

---

## 2. Supabase Edge Functions (`methvtchub/supabase/functions/`)

Configured in `supabase/config.toml` (`project_id = "kmaiqezwmmpmprpektvc"`):

| Function | `verify_jwt` | Method / Request Body | Behavior & Auth |
| :--- | :--- | :--- | :--- |
| `manage-user` | `false` *(manual check inside)* | `POST { action, userId, data }` | Extracts Bearer JWT via `supabaseAdmin.auth.getUser(token)`, requires caller role in `['developer','superadmin','founder','hr']` (else `403`). Supports `update_password`, `update_email`, `update_profile`, `delete_user`, `set_roles`. Logs `hr_<action>` into `system_logs`. |
| `reset-password` | `false` | `POST { email, password }` | Validates `password.length >= 8`, finds user via `auth.admin.listUsers()`, updates password via `auth.admin.updateUserById`. **Warning:** No OTP/email token check (see [AUTH.md](./AUTH.md)). |
| `discord-stats-share` | `true` (default) | `POST` | Requires `DISCORD_WEBHOOK_URL` env var. Calls `get_fleet_stats` and `get_leaderboard({ limit_count: 5 })` via service role and posts two Discord embeds. |
| `tmp-player` | `false` | `POST { tmpId }` | Validates numeric `tmpId`, proxies `GET https://api.truckersmp.com/v2/player/{tmpId}` with `User-Agent: AuraVTCHub/1.0`. |
| `vtc-events` | `true` (default) | `POST` / `GET` | Uses `VTC_ID` env var (fallback `'76045'`), proxies `https://api.truckersmp.com/v2/vtc/{vtcId}/events` and returns `data.response`. |
| `tmp-events` | `false` | — | **Commented out / inactive** (lines 1–62 commented out). |

---

## 3. Supabase RPCs & Realtime Channels

### PostgreSQL RPCs (`supabase.rpc(...)`)
- `get_fleet_stats()` → JSON summary (`total_distance`, `total_deliveries`, `total_fuel`, `total_income`, `total_expenses`, `total_profit`, `avg_load_weight`, `active_drivers`)
- `get_leaderboard({ limit_count })` → Table of top approved drivers
- `delete_old_system_logs()` → Purges `system_logs` older than 2 days (invoked from `DeveloperPanel.tsx` and hourly `pg_cron`)

### Realtime Channels
- `global-presence` (`AppLayout.tsx`): Supabase Presence tracking authenticated `user.id` online status (`usePresenceStore`).
- `aura-broadcasts` (`Events.tsx`, `useBroadcastListener.tsx`): Broadcast event `'event-alert'` sent by staff via `.httpSend(...)` to trigger in-app toasts and native notifications.

---

## 4. External REST APIs (Client-Side via `tauriFetch` / `fetch`)

| Service | Endpoint(s) | Used By |
| :--- | :--- | :--- |
| **TruckersMP v2** | `GET https://api.truckersmp.com/v2/player/{tmpId}`<br>`GET https://api.truckersmp.com/v2/vtc/{vtcId}/events`<br>`GET https://api.truckersmp.com/v2/vtc/{vtcId}/events/attending`<br>`GET https://truckersmp.com/user/{tmpId}/avatar` | `useTruckersMP.tsx`, `useAuth.tsx`, `useCombinedEvents.ts` |
| **TrucklineMP** | `GET {TLMP_BASE_URL}/users/{handleOrId}`<br>`GET {TLMP_BASE_URL}/vtcs/{vtcId}/events` | `useTrucklineMP.tsx`, `useAuth.tsx`, `useCombinedEvents.ts` |
| **Discord Webhook** | `POST {VITE_DISCORD_WEBHOOK_URL}` | `src/lib/discord.ts` (retries 3x on `429` / errors) |
| **GitHub Updater** | `GET https://raw.githubusercontent.com/Chetan302003/Meth-Hub/refs/heads/main/updater.json` | `tauri-plugin-updater` (`useAutoUpdater.tsx`) |
| **Mapbox** | Mapbox GL JS + Directions API (`VITE_MAPBOX_TOKEN`, optional) | `ConvoyRoutePlanner.tsx` (unmounted) |
