# MY HUB (METH VTC Hub) — System Documentation

> **Workspace Root:** `e:\HUB\methvtchub` · **Application Repository:** `e:\HUB\methvtchub\methvtchub`
> **Current App Version:** `1.2.0` (`package.json`, `src-tauri/tauri.conf.json`, `updater.json`)
> **Last Updated:** `2026-12-07`

Welcome to the centralized `system-docs` knowledge base for **MY HUB** (METH VTC Hub) — a Tauri v2 + React 18 + Rust + Supabase desktop application for Euro Truck Simulator 2 / American Truck Simulator VTC operations, shared-memory telemetry logging, and an in-game transparent HUD overlay.

---

## Documentation Index

| Document | Purpose |
| :--- | :--- |
| [PRD.md](./PRD.md) | Product vision, user personas, functional/non-functional requirements, planned initiatives |
| [FEATURES.md](./FEATURES.md) | Complete feature catalog mapped to pages, components, and implementation status |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System layers, Rust/WebView2/Supabase/DLL architecture, and core data flows |
| [DESIGN.md](./DESIGN.md) | Theme tokens, glassmorphism, typography, frameless shell, and HUD overlay design |
| [DATABASE.md](./DATABASE.md) | Supabase migrations, tables, enums, RLS policies, RPCs, `pg_cron`, and SQLite schema |
| [API.md](./API.md) | Tauri IPC commands/events, Supabase Edge Functions, RPCs, Realtime, and REST APIs |
| [AUTH.md](./AUTH.md) | Auth flows, `tauriStorage`, 8-tier RBAC, RLS mismatches, and security findings |
| [INTEGRATIONS.md](./INTEGRATIONS.md) | SCS Telemetry DLL, Discord RPC/Webhook, TruckersMP, TrucklineMP, Sentry, Aptabase, Updater |
| [MCP.md](./MCP.md) | Model Context Protocol status in repo and recommended server integrations |
| [SETUP.md](./SETUP.md) | Prerequisites, environment variables, local dev, Tauri build/signing, and Supabase setup |
| [PLAN.md](./PLAN.md) | Prioritized engineering roadmap (WIP stabilization, security fixes, tests, Live Radar) |
| [TESTING.md](./TESTING.md) | Current verification posture, build/lint commands, and recommended test strategy |
| [DEBUGGING.md](./DEBUGGING.md) | Troubleshooting guide for telemetry DLL, shared memory, SQLite, overlay, and Supabase |
| [AGENTS.md](./AGENTS.md) | Operational rules, repository invariants, and safety checklists for AI coding agents |
| [memory.md](./memory.md) | Project institutional memory, branding history, architectural decisions, and known drift |
| [tasks.md](./tasks.md) | Active tasks, completed milestones, WIP inventory, and backlog tracker |

---

## Related Existing Docs (`e:\HUB\methvtchub\docs\` & Repo Root)

- `docs/COACHES-DLC-TELEMETRY-INTEGRATION-REPORT.md` — Coaches DLC 18-channel shared memory v7 integration
- `docs/COACHES-ROUTE-HELPER-FEASIBILITY-REPORT.md` — Coaches Route Helper feasibility study
- `docs/PRD-LIVE-MAP-RADAR.md` & `docs/DESIGN-LIVE-MAP-RADAR.md` — Live Fleet Map Radar specs
- `docs/STAGED-IMPLEMENTATION-PLAN.md` & `docs/STAGE-4-WEB-PORTAL-INSTRUCTIONS.md` — 4-stage Live Radar rollout plan
- `methvtchub/README.md`, `methvtchub/MIGRATION_GUIDE.md`, `methvtchub/RESTORE_INSTRUCTIONS.md`, `HUB Updates.txt`
