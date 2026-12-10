# Tasks & Progress Tracker (`tasks.md`)

> **Project:** MY HUB (`v1.2.0`) · **Last Updated:** `2026-12-07`

---

## Completed Milestones

- [x] Core React 18 + Vite + Tailwind + shadcn/ui web portal (`v1.0.x`)
- [x] Supabase schema, 8-tier `app_role` RBAC, RLS policies, and hourly `pg_cron` log cleanup (`supabase/migrations/`)
- [x] Repo migration `Aura-Hub` → `Meth-Hub` & auto-updater setup (`v1.0.6` → `v1.2.0`)
- [x] Tauri v2 desktop wrapper, frameless custom `Titlebar`, tray icon (`meth-tray`), and `tauriStorage` session persistence
- [x] Native C++ telemetry DLL (`myhub_telemetry.dll`) + Rust shared-memory reader (`Local\AuraHubTelemetry` v6/v7, 186 channels)
- [x] Coaches DLC 18-channel bus telemetry integration (`BusJobInfo` + `JobInfo` bridge)
- [x] Offline-first SQLite queue (`sqlite:meth_logs.db` -> `job_logs_queue`) with UUID deduplication & background sync
- [x] Fleet Overview 5-tab analytics, paginated Supabase queries, and Sync Status UI
- [x] Discord Rich Presence (`rpc.rs`) + job/leaderboard webhooks (`discord.ts`, `discord-stats-share`)
- [x] Sentry error boundary + Aptabase analytics + NSIS Windows installer hooks

---

## In Progress (Uncommitted Working Tree as of `2026-12-07`)

- [ ] **In-Game Transparent HUD Overlay** (`src-tauri/src/overlay.rs`, `overlayManager.ts`, `useOverlayConfig.ts`, `Overlay.tsx`, `OverlayWindow.tsx`, `OverlayCanvas.tsx`, and 8 widgets under `src/components/overlay/widgets/`): verify & commit
- [ ] **TrucklineMP & Combined Events Integration** (`useTrucklineMP.tsx`, `useCombinedEvents.ts`, `types/events.ts`): verify API endpoints & commit
- [ ] **Runtime VTC Configuration** (`useVtcConfig.ts`, `config/vtc.ts`, `DeveloperPanel.tsx`): verify `app_settings.vtc_config` flow & commit
- [ ] **Markdown Announcements & Release Notes** (`MarkdownEditor.tsx`, `MarkdownView.tsx`, `Announcements.tsx`, `UpdateAnnouncementModal.tsx`): verify & commit
- [ ] **Edge Function Cleanup**: finalize removal of `tmp-servers/index.ts` and decide whether to restore or delete commented-out `tmp-events/index.ts`

---

## Backlog — Bugs, Security & Tech Debt

- [ ] **CRITICAL:** Replace unauthenticated `supabase/functions/reset-password/index.ts` with a verified password recovery flow
- [ ] **HIGH:** Align DB `public.is_staff()` / `vtc_events` RLS with frontend `useAuth.tsx` (`event_team`, `media`)
- [ ] **HIGH:** Resolve `system_logs` RLS vs HR client-side log inserts in `UserManagement.tsx` (and decide `superadmin` access)
- [ ] **MEDIUM:** Add migration for `profiles.last_seen` / `profiles.is_online` (or remove references) and regenerate `src/integrations/supabase/types.ts` for migrations 6–8
- [ ] **MEDIUM:** Align `.env.example` (`VITE_SUPABASE_ANON_KEY`) with `src/integrations/supabase/client.ts` (`VITE_SUPABASE_PUBLISHABLE_KEY`)
- [ ] **LOW:** Replace unconfigured Tailwind classes (`bg-aura-card`, `bg-aura-gray`, `bg-aura-blue`, `neon`)
- [ ] **LOW:** Remove unused `package.json` dependencies (`express`, `mongoose`, `cors`, `nodemon`) and either wire or remove `Index.tsx` & `DebugTelemetry.tsx`

---

## Backlog — Testing & Roadmap Features

- [ ] Add Vitest + React Testing Library (`npm test`) and Rust `cargo test` coverage (see [TESTING.md](./TESTING.md))
- [ ] Implement Coaches Route Helper ETA/delay/satisfaction HUD (`docs/COACHES-ROUTE-HELPER-FEASIBILITY-REPORT.md`)
- [ ] Implement Live Map Radar Stages 1–4 (`docs/STAGED-IMPLEMENTATION-PLAN.md`)
- [ ] Wire `ConvoyRoutePlanner.tsx` into Events / Routes UI
