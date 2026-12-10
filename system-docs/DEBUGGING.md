# Debugging & Troubleshooting Guide (`DEBUGGING.md`)

---

## 1. DevTools, Logs & Observability

- **WebView DevTools in Tauri:** `devtools` is `false` in `src-tauri/tauri.conf.json`, but developers can open DevTools at runtime via **Developer Panel** → **Open DevTools** (invokes Rust command `open_devtools` on the `"main"` window).
- **Tauri Log Plugin (`tauri-plugin-log`):** Configured in `src-tauri/src/lib.rs` at `Info` level writing to `Stdout`, `LogDir` (standard OS app log directory), and `Webview`.
- **In-App Audit Logs:** `/logs` (`SystemLogs.tsx`) shows the latest 100 `system_logs` entries (scoped by role; `pg_cron` purges logs older than 2 days).
- **Sentry & Aptabase:** Check Sentry for WebView exceptions (`TelemetryContext` also logs warnings on `0`-distance delivered jobs). Test triggers exist in `/developer`.

---

## 2. Telemetry & Shared Memory Troubleshooting (`Local\AuraHubTelemetry`)

### Symptom: Telemetry stays "Disconnected" when ETS2/ATS is running
1. **Verify DLL location:** Confirm `myhub_telemetry.dll` (and `bus_offsets.ini`) exist in `<GameDir>\bin\win_x64\plugins\myhub_telemetry.dll`. Re-install from **Telemetry** or **Settings** if missing.
2. **Accept SDK Warning:** ETS2/ATS shows a popup on startup asking to enable third-party SDK plugins; click OK.
3. **Use Standalone Rust Probe:** Run the secondary probe binary in `src-tauri/src/bin/probe.rs` to verify raw shared memory output on stdout:
   ```powershell
   cd e:\HUB\methvtchub\methvtchub
   cargo run --manifest-path src-tauri/Cargo.toml --bin probe
   ```
4. **Inspect Live Telemetry JSON:** In `TelemetryPanel.tsx`, toggle the raw JSON stream view (or temporarily route `src/pages/DebugTelemetry.tsx`) to inspect exact fields returned by `get_telemetry_data`.
5. **Version Mismatch:** `telemetry.rs` only accepts `SHARED_MEM_VERSION == 7` or `6`. If an older `aura_hub_telemetry.dll` was copied manually, replace it with `src-tauri/resources/myhub_telemetry.dll`.

### Symptom: Job not logged or 0 km distance
- `useAutoJobLogger` ignores single-tick odometer jumps `>= 50 km` (teleport/fast-travel guard) and requires `isApproved` (`approval_status = 'approved'` or `isStaff` in UI, plus `is_approved()` in Supabase RLS).
- If a driver has `role = 'driver'` and `approval_status = 'pending'`, Supabase RLS will reject `job_logs` inserts even if jobs queue locally in SQLite.

---

## 3. SQLite Offline Queue (`sqlite:meth_logs.db`)

- **Check Pending Count:** Shown on `/telemetry` (`Sync Status` card) via `useLocalDb().checkPendingCount()`.
- **Common Sync Failures:**
  - `401` / RLS `403`: User is unapproved (`is_approved()` fails) or session expired.
  - Legacy non-UUID IDs: `syncJobsToSupabase()` automatically deletes `job_logs_queue` rows where `id.length !== 36`.
  - Schema mismatch: Ensure all 8 migrations in `supabase/migrations/` (especially migrations 6–8 adding `job_id`, `status`, `had_reconnect`, `used_ferry`, etc.) have been applied to the target Supabase project.

---

## 4. Transparent HUD Overlay Issues (`overlay.rs`, `OverlayWindow.tsx`)

- **Overlay not appearing in-game:**
  - ETS2/ATS must run in **Borderless Windowed** or **Windowed** mode (exclusive fullscreen blocks transparent always-on-top windows).
  - `overlay.rs` hides the overlay whenever the game is minimized (`IsIconic`), unfocused (`is_game_window_focused`), or paused (`is_game_paused` checking offset 21 in shared memory).
  - `find_game_window()` looks for window class `"Prism3D"` or foreground window title containing `"euro truck simulator"`, `"american truck simulator"`, `"truckersmp"`, or `"trucklinemp"`.
- **Stuck in Edit Mode / Capturing Mouse Clicks:**
  - Press `Esc` or `Ctrl+Shift+O` (polled every `200ms` via `GetAsyncKeyState` in `overlay.rs`), or click **Save & Exit** on the floating HUD Editor toolbar.
- **Corrupt Widget Layout:**
  - Click **Reset** in `/overlay` or clear `localStorage` key `myhub-overlay-config-v2`.

---

## 5. Build, Auth & Edge Function Pitfalls

- **`cargo build` fails with missing `VITE_APTABASE_APP_KEY`:** Ensure `.env` exists in `methvtchub/.env` with `VITE_APTABASE_APP_KEY` set (`src-tauri/build.rs` loads `../.env`).
- **Supabase client anon key undefined:** `src/integrations/supabase/client.ts` reads `VITE_SUPABASE_PUBLISHABLE_KEY`, while `.env.example` names it `VITE_SUPABASE_ANON_KEY`. Verify `.env` defines `VITE_SUPABASE_PUBLISHABLE_KEY`.
- **Window appears dead when clicking X:** Expected behavior — `lib.rs` intercepts `CloseRequested` and hides the window to system tray `meth-tray`. Right-click the tray icon → **Quit** to exit completely.
- **Clearing stuck Desktop Session:** Delete `${key}.json` inside Windows `%LOCALAPPDATA%\com.methvtc.hub\` (`tauriStorage` path).
