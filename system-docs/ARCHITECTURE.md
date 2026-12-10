# System Architecture

> **Runtime:** Tauri v2 (Rust + WebView2) · **Frontend:** React 18 + TypeScript + Vite · **Local Persistence:** SQLite + AppLocalData · **Cloud Backend:** Supabase (PostgreSQL, Auth, Realtime, Edge Functions)

---

## 1. High-Level Architecture Diagram

```mermaid
flowchart TB
    subgraph Game["Simulator Process (Windows)"]
        ETS2["ETS2 / ATS / TruckersMP / TrucklineMP"]
        DLL["myhub_telemetry.dll\n(C++ SCS SDK + Bus Pattern Scanner)"]
        SHM["Windows Shared Memory\nLocal\\AuraHubTelemetry (v6 / v7, 4856 B)"]
        ETS2 --> DLL --> SHM
    end

    subgraph Desktop["Tauri v2 Desktop App (MY HUB v1.2.0)"]
        subgraph Rust["Rust Backend (src-tauri/src/)"]
            LIB["lib.rs (Plugins, Tray, Commands)"]
            TEL["telemetry.rs (SHM Reader, Focus/Pause)"]
            OVL["overlay.rs (200ms Game Rect & Edit Sync)"]
            RPC["rpc.rs (Discord IPC Client)"]
        end

        subgraph Webviews["WebView2 Windows"]
            MAIN["Main Window (#/dashboard, etc.)\nReact 18 + Zustand + React Query"]
            HUD["Overlay Window (#/overlay-window)\nOverlayCanvas + 8 HUD Widgets"]
        end

        SQLITE[("Local SQLite\nsqlite:meth_logs.db\n(job_logs_queue)")]
        APPDATA[("AppLocalData\nAuth JSON + Cached Avatars")]
    end

    subgraph Cloud["Cloud & External Services"]
        SUPA["Supabase (kmaiqezwmmpmprpektvc)\nPostgres + RLS + Auth + Realtime + Edge Functions"]
        TMP["TruckersMP & TrucklineMP APIs"]
        DISC["Discord Local IPC & Webhooks"]
        OBS["Sentry + Aptabase + GitHub Updater"]
    end

    SHM --> TEL
    TEL -->|100ms-5s IPC| MAIN
    TEL -->|100ms-5s IPC| HUD
    OVL -->|overlay-active/edit events| HUD
    MAIN <-->|overlay-config-changed| HUD
    MAIN --> SQLITE
    MAIN <--> APPDATA
    MAIN <-->|tauriFetch + Auth| SUPA
    MAIN -->|tauriFetch| TMP
    MAIN --> RPC --> DISC
    MAIN -->|Webhook POST| DISC
    MAIN --> OBS
```

---

## 2. Layer Responsibilities

### 2.1 Native Simulator Layer (`myhub_telemetry.dll` + Shared Memory)
- Installed into `<GameDir>\bin\win_x64\plugins\myhub_telemetry.dll` alongside optional `bus_offsets.ini`.
- Writes `AuraTelemetryRaw` (`#[repr(C, packed)]`, `4856` bytes in v7) to the Windows named memory-mapped file `Local\AuraHubTelemetry`.
- Supports both standard ETS2/ATS SCS SDK telemetry (186 channels across truck, trailer, job, navigation, damage, lights, inputs) and Coaches DLC bus/passenger data (`BusTelemetryDataRaw`).

### 2.2 Rust Tauri Core (`src-tauri/src/`)
- **`main.rs`**: Entry point (`#[tokio::main]`) delegating to `app_lib::run()`.
- **`lib.rs`**: Registers Tauri plugins (`process`, `shell`, `fs`, `http`, `dialog`, `notification`, `aptabase`, `sql`, `updater`, `single_instance`, `log`), creates system tray `meth-tray`, intercepts close to hide to tray, exposes 11 Tauri commands, and triggers `overlay::start_overlay_sync_task`.
- **`telemetry.rs`**: Opens `Local\AuraHubTelemetry` via `OpenFileMappingW` / `MapViewOfFile` + `VirtualQuery` bounds checks; converts m/s → km/h (`* 3.6`) and 0..1 wear → percentage (`* 100.0`); checks foreground game window focus (`is_game_window_focused`) and pause state (`is_game_paused`).
- **`overlay.rs`**: Runs a `200ms` Tokio loop locating `Prism3D` or foreground game windows, snaps the `"overlay"` window to the game client rect (`GetClientRect` + `ClientToScreen`), toggles `set_ignore_cursor_events`, polls `Esc` / `Ctrl+Shift+O` in Edit Mode, and emits `overlay-active-changed` / `overlay-edit-mode-changed`.
- **`rpc.rs`**: Manages `DiscordIpcClient` (`DiscordState` mutexes) with automatic reconnect on activity update failure.
- **`bin/probe.rs`**: Standalone CLI diagnostic binary reading `scs_sdk_telemetry::shared_memory::SharedMemory` every `500ms`.

### 2.3 React Frontend (`src/`)
- **Routing (`src/App.tsx`):** `HashRouter` (required for packaged Tauri `file://`/custom-protocol assets) splitting `#/overlay-window` (transparent HUD shell) from `MainShell` (`<Titlebar />` + `ProtectedRoute` + `<AppLayout />`).
- **Context & Lifecycle Providers:**
  - `AuthProvider` (`useAuth.tsx`): Session verification, `profiles` & `user_roles` fetching, `isStaff` / `isApproved` helpers.
  - `TelemetryProvider` (`TelemetryContext.tsx`): Single shared telemetry + auto-job-logger pipeline for the whole app, persisting finished jobs to SQLite, firing Discord webhooks & Aptabase events, and invalidating React Query caches.
- **State Partitioning:**
  - **Server Cache:** `@tanstack/react-query` (`fleetStats`, `fleetLeaderboard`, `personalStats`, `weeklyData`, `vtcConfig`, `combinedEvents`, `announcements`).
  - **Client Ephemeral / UI Preferences:** Zustand (`useUIStore`, `useTelemetryStore`, `useEventRemindersStore`, `usePerformanceStore`, `usePresenceStore`) + `localStorage`.
  - **Offline Queue:** `@tauri-apps/plugin-sql` (`sqlite:meth_logs.db` -> `job_logs_queue`).

### 2.4 Cloud Backend (`supabase/`)
- **PostgreSQL + RLS:** 8 tables, 2 enums, 8 security-definer/trigger functions, and hourly `pg_cron` log cleanup (`delete_old_system_logs`).
- **Supabase Realtime:**
  - `global-presence` channel (online driver tracking in `AppLayout.tsx`).
  - `aura-broadcasts` channel (staff-triggered `event-alert` broadcast to connected clients via `useBroadcastListener.tsx`).
- **Edge Functions (Deno):** `manage-user`, `reset-password`, `discord-stats-share`, `tmp-player`, `vtc-events` (plus commented-out `tmp-events`).

---

## 3. Key Data Flows

### 3.1 Automated Job Lifecycle & Offline Sync
1. `useTelemetry()` polls `invoke('get_telemetry_data')` at `100ms` while game is connected.
2. `useAutoJobLogger()` detects `job.active` transition, assigns `jobId = crypto.randomUUID()`, accumulates real odometer distance (filtering `>= 50 km` teleports), fuel consumed, ferry/toll expenses, and reconnect flags.
3. On delivery, cancellation, or TMP dropped-job detection (`>= 90%` planned distance or ferry/teleport after `3000ms` grace), `TelemetryProvider` deduplicates by `job.id`, saves to `sqlite:meth_logs.db` (`synced = 0`), triggers Discord webhook + Aptabase, and calls `syncJobsToSupabase()`.
4. `Dashboard.tsx` (every `30s`) and `Telemetry.tsx` (`Sync Now`) retry any `synced = 0` rows via Supabase `job_logs.upsert(..., { onConflict: 'id' })`.

### 3.2 Dual-Window Overlay Synchronization
1. User edits HUD layout in `/overlay` (`Overlay.tsx`) or directly inside the overlay (`OverlayWindow.tsx`).
2. `useOverlayConfig` writes to `localStorage` (`myhub-overlay-config-v2`), dispatches DOM `overlay-config-change`, and emits Tauri cross-window event `overlay-config-changed`.
3. `overlayManager.ts` updates `OVERLAY_ACTIVE` / `OVERLAY_EDIT_MODE` in Rust via IPC; Rust's `200ms` task aligns `"overlay"` over the simulator client area and hides it whenever paused or unfocused.
