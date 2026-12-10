# MCP (Model Context Protocol) Status & Guidelines (`MCP.md`)

> **Repository Inspected:** `e:\HUB\methvtchub` & `e:\HUB\methvtchub\methvtchub` (`2026-12-07`)

---

## 1. Current Repository MCP Status

**No repository-local MCP servers or client configuration files are currently configured.**

- Checked locations: `.mcp.json`, `.cursor/`, `.claude/`, `.gemini/` — none exist inside `e:\HUB\methvtchub` or `e:\HUB\methvtchub\methvtchub`.
- The only IDE-specific config in the repo is `methvtchub/.vscode/settings.json`, which configures Deno for Supabase Edge Functions:
  ```json
  {
      "deno.enable": false,
      "deno.enablePaths": ["supabase/functions"],
      "deno.unstable": true
  }
  ```

---

## 2. How External Services Are Connected Today

Instead of MCP, the application integrates with backends and tooling directly via:
- **Supabase JS SDK + Deno Edge Functions** (`src/integrations/supabase/client.ts`, `supabase/functions/*`)
- **Tauri v2 Rust IPC** (`src-tauri/src/lib.rs`, `telemetry.rs`, `overlay.rs`, `rpc.rs`)
- **Direct REST via `@tauri-apps/plugin-http`** (TruckersMP, TrucklineMP, Discord Webhooks, GitHub `updater.json`)

---

## 3. Recommended MCP Setup for AI-Assisted Development

If you enable MCP servers in your local AI IDE / agent environment for this project, keep these boundaries in mind:

| Candidate MCP Server | Intended Use Case | Security / Guardrail |
| :--- | :--- | :--- |
| **Supabase MCP** | Inspect live RLS policies, apply migrations (`supabase/migrations/`), regenerate `src/integrations/supabase/types.ts` (to resolve migrations 6–8 drift), inspect `pg_cron` logs. | Never expose `SUPABASE_SERVICE_ROLE_KEY` in client code or committed config files. Prefer read-only/project-scoped tokens in dev. |
| **GitHub MCP** | Manage releases, tags, and `updater.json` workflow for `Chetan302003/Meth-Hub`. | Keep `updater.key` (minisign private key) strictly local and gitignored. |
| **Context7 / Docs MCP** | Look up Tauri v2 (`@tauri-apps/api ~2.10`), `@supabase/supabase-js`, React Query v5, and Recharts APIs. | Verify generated code against `package.json` and `src-tauri/Cargo.toml` pinned versions. |

---

## 4. Rules for Agents Using MCP Tools

1. **Do not commit secrets** into `.mcp.json` or `.vscode/settings.json`; use environment variable references.
2. **Do not bypass `supabase/migrations/`** by making ad-hoc schema edits via a database MCP without writing a corresponding SQL migration file and updating [DATABASE.md](./DATABASE.md).
3. **Never touch `e:\HUB\methvtchub\*.env`** or `methvtchub\.env` via MCP or expose their contents in logs/docs.
