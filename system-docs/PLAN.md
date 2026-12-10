# Engineering Plan & Roadmap

> **Baseline:** MY HUB `v1.2.0` (`2026-12-07`)

This plan organizes immediate stabilization of uncommitted in-progress features, critical security and schema-drift fixes, quality tooling, and upcoming feature milestones.

---

## Phase 1: Stabilize & Commit Current Work-in-Progress (Immediate)

There is substantial uncommitted work in `e:\HUB\methvtchub\methvtchub` (`git ls-files -m` + untracked files):
1. **HUD Overlay System (`overlay.rs`, `overlayManager.ts`, `useOverlayConfig.ts`, `Overlay.tsx`, `OverlayWindow.tsx`, 8 widgets):**
   - Verify Edit Mode (`Esc`, `Ctrl+Shift+O`, drag/scale, `Save & Exit`) and Live Mode click-through across Borderless Windowed ETS2/ATS.
   - Confirm `overlay-config-changed` syncs cleanly between `main` and `overlay` windows.
2. **TrucklineMP + Combined Events + Runtime VTC Config:**
   - Verify `useTrucklineMP.tsx`, `useCombinedEvents.ts`, and `useVtcConfig.ts` (`app_settings.vtc_config`) with `npm run build` and `npm run lint`.
   - Remove or restore `supabase/functions/tmp-events/index.ts` (currently fully commented out) and confirm deletion of `supabase/functions/tmp-servers/index.ts`.
3. **Commit & Tag Checkpoint:**
   - Review all modified/untracked files and create clean, scoped commits on `main`.

---

## Phase 2: Security, Auth & Schema Drift Remediation (High Priority)

1. **Secure `reset-password` Edge Function (`supabase/functions/reset-password/index.ts`):**
   - Currently accepts `{ email, password }` with `verify_jwt = false` and calls `auth.admin.updateUserById` without email/OTP/token verification. Replace with Supabase standard recovery email flow (`supabase.auth.resetPasswordForEmail`) or require verified recovery token/admin auth.
2. **Align `is_staff()` & `is_approved()` Between DB RLS and Frontend (`useAuth.tsx`):**
   - DB `public.is_staff()` checks `developer | superadmin | founder | management | hr`, whereas `useAuth.tsx` also includes `event_team` and `media`. Update DB `is_staff()` (or `vtc_events` RLS policies) so `event_team` can actually insert/update/delete `vtc_events` without RLS 403s.
   - Align `system_logs` RLS (`developer | founder | management`) vs `UserManagement.tsx` (where `hr` attempts client-side `system_logs` inserts on approve/reject) and `superadmin` visibility.
3. **Reconcile Schema & TypeScript Types (`src/integrations/supabase/types.ts`):**
   - Add a migration for `profiles.last_seen` (`TIMESTAMPTZ`) and `profiles.is_online` (`BOOLEAN`) if used by `usePresence.ts`, `App.tsx`, and `PlayerStats.tsx` (or remove dead references).
   - Regenerate `src/integrations/supabase/types.ts` so `job_logs` includes columns from migrations 6–8 (`job_id`, `planned_distance_km`, `status`, truck/trailer/damage/reconnect/ferry columns), eliminating `as any` casts.
4. **Cleanup Dead / Unused Artifacts:**
   - Audit `package.json` unused backend dependencies (`express`, `mongoose`, `cors`, `nodemon`), unrouted `src/pages/Index.tsx` / `DebugTelemetry.tsx`, and unconfigured Tailwind classes (`bg-aura-card`, `bg-aura-gray`, `bg-aura-blue`, `neon`).

---

## Phase 3: Automated Testing & CI Verification

1. Add **Vitest + React Testing Library** for pure hooks/utilities (`useAutoJobLogger`, `mergeConfig` in `useVtcConfig.ts`, `overlay.ts` config sanitizer, `avatarStorage.ts`, `discord.ts` retry logic).
2. Add **`cargo test`** unit tests in `src-tauri/src/telemetry.rs` (unit conversions, `AuraTelemetryRaw` layout/size assertions, bus passenger mass calculation) and `overlay.rs` state transitions.
3. Add a GitHub Actions CI workflow running `npm run lint`, `npm run build`, `vitest run`, and `cargo check --manifest-path src-tauri/Cargo.toml`.

---

## Phase 4: Next Product Milestones (from `e:\HUB\methvtchub\docs\`)

1. **Coaches Route Helper (`docs/COACHES-ROUTE-HELPER-FEASIBILITY-REPORT.md`):**
   - Populate `bus_offsets.ini` pointer chains or pattern scanner offsets in DLL, compute real-time stop ETA using `local_scale`, track delay, and add a Coach Route Helper widget to `OverlayCanvas`.
2. **Live Fleet Map Radar (`docs/STAGED-IMPLEMENTATION-PLAN.md`):**
   - Stage 1: Desktop `useRadarBroadcaster` (`2s–8s` adaptive throttling on Supabase Realtime Broadcast, zero Postgres writes).
   - Stage 2: Zustand `radarStore` + Leaflet (`L.CRS.Simple`) + Cloudflare R2 map tiles.
   - Stage 3: Convoy spacing HUD & 100-driver load simulation.
   - Stage 4: Web portal companion (`docs/STAGE-4-WEB-PORTAL-INSTRUCTIONS.md`).
3. **Convoy Route Planner Integration:**
   - Mount `src/components/route-planner/ConvoyRoutePlanner.tsx` inside `/events` or a dedicated `/routes` page and configure `VITE_MAPBOX_TOKEN` if interactive directions are desired.
