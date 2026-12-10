# AI Agent Operating Guide (`AGENTS.md`)

Instructions and repository invariants for AI coding agents working in `e:\HUB\methvtchub`.

---

## 1. Workspace & Repository Layout

- **Outer Workspace (`e:\HUB\methvtchub`):** Holds `docs/` (feasibility/radar plans), `system-docs/` (this documentation suite), `extra/`, `file/`, root `.env` scratch files, and `methvtchub/`.
- **Git Repository (`e:\HUB\methvtchub\methvtchub`):** Contains the actual Tauri + React + Supabase codebase (`src/`, `src-tauri/`, `supabase/`). Always run `npm`, `cargo`, and `git` commands inside `e:\HUB\methvtchub\methvtchub`.

---

## 2. Critical Codebase Invariants

1. **Dual-Runtime Awareness (Web + Tauri v2):**
   - Never assume `window.__TAURI_INTERNALS__` exists in plain browser dev mode. Gate Tauri IPC (`invoke`), `@tauri-apps/plugin-sql`, `@tauri-apps/plugin-fs`, and `@tauri-apps/plugin-http` behind Tauri environment detection (see `src/integrations/supabase/client.ts` and `src/lib/tauri.ts`).
   - Use `HashRouter` (`src/App.tsx`); packaged Tauri apps load via custom protocol where browser history routes break on reload.
2. **Auth Storage & Fetch:**
   - `supabase` in `src/integrations/supabase/client.ts` uses `tauriStorage` (`AppLocalData/*.json`) in Tauri and `tauriFetch` from `@tauri-apps/plugin-http`. Do not replace these with plain `localStorage` or native `fetch` without testing packaged Tauri CORS/session persistence.
3. **Compile-Time Rust Env Requirements:**
   - `src-tauri/build.rs` reads `../.env` and `src-tauri/src/lib.rs` evaluates `env!("VITE_APTABASE_APP_KEY")` at compile time. Never strip `build.rs` or assume runtime-only env vars for Aptabase.
4. **Windows-Only Shared Memory Layout:**
   - `AuraTelemetryRaw` in `src-tauri/src/telemetry.rs` is `#[repr(C, packed)]` and compile-time size-asserted at `4856` bytes (`SHARED_MEM_VERSION == 7`, with `v6` slice compatibility). Never reorder or resize fields without matching the C++ `myhub_telemetry.dll` struct layout.
5. **Security & Capabilities:**
   - Any new Tauri plugin command, external API domain, or filesystem scope must be added to both `src-tauri/capabilities/default.json` and CSP (`connect-src`) in `src-tauri/tauri.conf.json`.
   - Never read, print, or commit real secrets from `.env`, `*.env`, `updater.key`, or Supabase service role keys.
6. **Current Uncommitted WIP Awareness:**
   - As of `2026-12-07`, the HUD Overlay (`overlay.rs`, `Overlay.tsx`, `OverlayWindow.tsx`, 8 widgets), TrucklineMP (`useTrucklineMP.tsx`), `useCombinedEvents.ts`, `useVtcConfig.ts`, and `MarkdownEditor`/`MarkdownView` are uncommitted in the working tree. Do not revert or overwrite them unless explicitly instructed.
7. **Known Drift to Respect (or Fix Carefully):**
   - `src/integrations/supabase/types.ts` lags behind migrations 6–8 on `job_logs` and includes `profiles.last_seen` / `profiles.is_online` which lack migrations.
   - `useAuth.tsx` `isStaff` includes `event_team` & `media`, whereas DB `public.is_staff()` does not.

---

## 3. Verification Commands (PowerShell on Windows)

```powershell
cd e:\HUB\methvtchub\methvtchub
npm run lint
npm run build
cargo check --manifest-path src-tauri/Cargo.toml
```

- Always inspect `git status` / `git ls-files -m` before and after edits.
- Keep documentation in `e:\HUB\methvtchub\system-docs\` updated whenever you modify database migrations, Tauri commands, Edge Functions, routes, or environment variables.
