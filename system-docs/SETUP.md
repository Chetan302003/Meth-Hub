# Setup & Installation Guide

> **Application Root:** `e:\HUB\methvtchub\methvtchub`
> **Target OS:** Windows 10/11 (x64) for Tauri desktop + ETS2/ATS shared-memory telemetry

---

## 1. Prerequisites

- **Node.js:** v18+ (npm or bun; `package-lock.json` and `bun.lockb` are present)
- **Rust Toolchain:** `rustup` + `cargo` (MSVC target `x86_64-pc-windows-msvc`)
- **Visual Studio C++ Build Tools:** Desktop development with C++ + Windows SDK (required for Tauri & `windows` crate)
- **WebView2 Runtime:** Pre-installed on Windows 11 (required on Windows 10)
- **Supabase CLI** *(optional, for pushing migrations and deploying Edge Functions)*

---

## 2. Repository & Environment Configuration

1. Clone or open `e:\HUB\methvtchub\methvtchub`.
2. Install frontend dependencies:
   ```powershell
   cd e:\HUB\methvtchub\methvtchub
   npm install
   ```
3. Copy `.env.example` to `.env` and populate values (also read by `src-tauri/build.rs` at Rust compile time via `dotenvy`):

| Variable | Scope | Description |
| :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | Frontend | Supabase project URL (`https://kmaiqezwmmpmprpektvc.supabase.co`) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_ANON_KEY` | Frontend | Supabase anon/publishable key (`client.ts` reads `VITE_SUPABASE_PUBLISHABLE_KEY`; `.env.example` lists `VITE_SUPABASE_ANON_KEY` — ensure your `.env` matches `client.ts`) |
| `VITE_SENTRY_DSN` | Frontend | Sentry browser/webview DSN (optional) |
| `SENTRY_AUTH_TOKEN` | Build (`vite.config.ts`) | Sentry Vite plugin source-map upload token |
| `VITE_APTABASE_APP_KEY` | Rust + Frontend | Required at Rust compile time (`env!("VITE_APTABASE_APP_KEY")` in `src-tauri/src/lib.rs`) |
| `VITE_VTC_ID` | Frontend | Legacy fallback TruckersMP VTC ID |
| `VITE_TMP_VTC_ID` | Frontend | Default TruckersMP VTC ID |
| `VITE_TLMP_VTC_ID` | Frontend | Default TrucklineMP VTC ID |
| `VITE_TLMP_API_URL` | Frontend | TrucklineMP API base URL (default `https://api.trucklinemp.com`) |
| `VITE_TLMP_API_KEY` | Frontend | Optional TrucklineMP Bearer token |
| `VITE_DISCORD_WEBHOOK_URL` | Frontend | Optional Discord webhook for `src/lib/discord.ts` job alerts |
| `VITE_MAPBOX_TOKEN` | Frontend | Optional Mapbox token for `ConvoyRoutePlanner.tsx` |
| `VTC_ID` | Supabase Edge Fn | Used by `supabase/functions/vtc-events/index.ts` |
| `DISCORD_WEBHOOK_URL` | Supabase Edge Fn | Required secret for `discord-stats-share` Edge Function |

> **Important:** `src-tauri/src/lib.rs` uses compile-time `env!("VITE_APTABASE_APP_KEY")`. If `VITE_APTABASE_APP_KEY` is missing from `.env` or the shell environment, `cargo build` / `tauri dev` will fail to compile.

---

## 3. Running Locally

### Web-Only Dev Server
```powershell
cd e:\HUB\methvtchub\methvtchub
npm run dev
```
Serves Vite on `http://localhost:8080` (`tauri.conf.json` `devUrl`). Note that Tauri IPC commands (`get_telemetry_data`, SQLite `meth_logs.db`, Discord RPC, overlay window) only operate inside the Tauri desktop window.

### Full Tauri Desktop Development
```powershell
cd e:\HUB\methvtchub\methvtchub
npm run tauri dev
```
Runs `beforeDevCommand` (`npm run dev`), compiles `src-tauri`, and launches the `MY HUB` desktop window + tray icon.

---

## 4. Installing the Simulator Telemetry DLL

The app bundles `src-tauri/resources/myhub_telemetry.dll` and `src-tauri/resources/bus_offsets.ini`.

- **In-App (Recommended):**
  - Open **Telemetry** → **Install Telemetry Plugin** (`install_telemetry_plugin` command), or **Settings** → **Install Plugin**.
  - Default target: `C:\Program Files (x86)\Steam\steamapps\common\Euro Truck Simulator 2\bin\win_x64\plugins\` (prompts for custom folder if not found).
- **Manual:** Copy `myhub_telemetry.dll` and `bus_offsets.ini` into `<ETS2 or ATS>\bin\win_x64\plugins\`. Restart the simulator and accept the SDK telemetry warning prompt on launch.

---

## 5. Production Build & Signed Auto-Updater Release

1. Update version consistently across:
   - `methvtchub/package.json` (`"version"`)
   - `methvtchub/src-tauri/tauri.conf.json` (`"version"`)
   - `methvtchub/updater.json` (`"version"`, `"notes"`, `"pub_date"`, `"url"`, `"signature"`)
2. Ensure `updater.key` / `updater.key.pub` (gitignored signing keys; see `RESTORE_INSTRUCTIONS.md`) are present and build:
   ```powershell
   cd e:\HUB\methvtchub\methvtchub
   npm run tauri build
   ```
3. Artifacts are generated under `src-tauri/target/release/bundle/nsis/` (e.g., `MY.HUB_<ver>_x64-setup.exe` and `.sig`).
4. Paste the `.sig` file contents into `updater.json` (`platforms.windows-x86_64.signature`), upload the installer to the matching GitHub Release tag on `Chetan302003/Meth-Hub`, and push `updater.json` to `main`.

---

## 6. Supabase Setup

- **Database Migrations:** Apply all 8 files in `methvtchub/supabase/migrations/` in chronological order (`supabase db push` or Supabase SQL Editor).
- **Edge Functions:** Deploy functions under `methvtchub/supabase/functions/` (`manage-user`, `reset-password`, `discord-stats-share`, `tmp-player`, `vtc-events`) and configure secrets (`SUPABASE_SERVICE_ROLE_KEY`, `DISCORD_WEBHOOK_URL`, `VTC_ID`).
