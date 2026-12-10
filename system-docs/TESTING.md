# Testing & Quality Assurance (`TESTING.md`)

> **Current Status (Verified `2026-12-07`):** **No automated test suite exists in the repository.**
> There is no `test` script in `package.json`, no `*.test.*` / `*.spec.*` files, no Vitest/Jest/Playwright config, and no Rust `#[test]` / `#[cfg(test)]` unit tests in `src-tauri/`.

---

## 1. Currently Available Automated Checks

Run these from `e:\HUB\methvtchub\methvtchub`:

| Check | Command | What It Verifies |
| :--- | :--- | :--- |
| **ESLint** | `npm run lint` | TypeScript/React lint rules (`eslint.config.js`; note `@typescript-eslint/no-unused-vars` is `"off"`). |
| **TypeScript + Vite Build** | `npm run build` | Bundling, JSX/TS transforms, asset resolution (`dist/`). *(Note: Vite uses SWC and does not run full `tsc --noEmit`; run `npx tsc --noEmit` separately for strict typechecking).* |
| **Rust Check / Compile** | `cargo check --manifest-path src-tauri/Cargo.toml` | Rust typechecking, Windows FFI bindings, and compile-time `size_of::<AuraTelemetryRaw>() == 4856` assertion in `telemetry.rs` (requires `VITE_APTABASE_APP_KEY` in `.env`). |

---

## 2. Recommended Automated Test Strategy

### 2.1 Frontend Unit Tests (Vitest)
High-value targets with pure logic or mockable boundaries:
- **`useAutoJobLogger` (`src/hooks/useTelemetry.tsx`):**
  - Teleport spike filtering (`>= 50 km` odometer jump ignored).
  - Ferry/train expense accumulation and `used_ferry` flag.
  - TMP dropped-job completion heuristic (`>= 90%` planned distance after `3000ms` disappearance).
- **`useVtcConfig.ts` (`mergeConfig`):** Normalization of partial/malformed `app_settings.vtc_config` payloads.
- **`src/types/overlay.ts` / `useOverlayConfig.ts`:** Widget sanitization against allowed IDs (`session`, `telemetry`, `indicators`, `job`, `fuel`, `condition`, `navigation`, `notifications`) and scale/opacity bounds.
- **`src/lib/discord.ts`:** Retry & `429 Retry-After` backoff logic.
- **`src/hooks/useFleetStats.tsx`:** Bidirectional `id` / `job_id` deduplication between Supabase rows and SQLite `job_logs_queue`.

### 2.2 Rust Unit Tests (`src-tauri/src/`)
- **`telemetry.rs`:**
  - `AuraTelemetryRaw` byte size (`4856`) and field offsets (`bus_job_active` boundary for v6 vs v7).
  - Speed (`* 3.6`), wear (`* 100.0`), and Coaches DLC passenger mass (`pax * 75 kg`) calculations.
- **`overlay.rs`:** State transitions (`set_overlay_active_state(false)` disabling edit mode; `set_overlay_edit_mode_state(true)` activating overlay).

### 2.3 Database & Edge Function Verification
- Verify RLS policies per role (`driver`, `event_team`, `hr`, `management`, `founder`, `superadmin`, `developer`) against a local or staging Supabase instance.
- Test `manage-user` JWT rejection (`401`/`403` for non-HR/non-admin callers).

---

## 3. Manual Desktop & Simulator QA Checklist

1. **Auth & Offline Mode:** Sign in online → disconnect network → reload app → confirm `tauriStorage` session persists; log a job offline → confirm `pendingCount` increments → reconnect → confirm `job_logs_queue.synced = 1` and Supabase row created.
2. **Telemetry & Coaches DLC:** Launch ETS2 (Borderless Windowed) with `myhub_telemetry.dll` → verify `TelemetryPanel` shows `Connected`, live speed/RPM/fuel, and `BusJobInfo` when running a Coaches job.
3. **HUD Overlay:** Toggle Overlay ON → enter Edit Mode → drag/scale widgets → press `Esc` or `Save & Exit` → confirm click-through works in-game and overlay hides on pause (`Esc` in ETS2) or Alt-Tab.
4. **Discord RPC & Webhook:** Verify Discord client shows `"Hauling <cargo>"` within 15s and webhook receives start/completion embeds.
5. **Auto-Updater:** Compare `package.json`, `tauri.conf.json`, and `updater.json` versions; verify update prompt triggers when remote `updater.json` has a higher semver.
