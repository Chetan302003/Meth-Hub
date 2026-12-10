# Authentication, Authorization & Security (`AUTH.md`)

> **Primary Files:** `src/hooks/useAuth.tsx` · `src/integrations/supabase/client.ts` · `src/integrations/supabase/storage.ts` · `src/pages/Auth.tsx` · `src/pages/UserManagement.tsx` · `supabase/functions/manage-user/index.ts` · `supabase/functions/reset-password/index.ts`

---

## 1. Session Lifecycle & Persistence

- **Supabase Client (`src/integrations/supabase/client.ts`):**
  - Uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` with `flowType: 'pkce'`, `persistSession: true`, `autoRefreshToken: true`, and `detectSessionInUrl: false`.
  - Wraps HTTP calls with `@tauri-apps/plugin-http` (`tauriFetch`) when running inside Tauri (`__TAURI_INTERNALS__` / `__TAURI__` / `__TAURI_IPC__`).
- **Storage Adapter (`src/integrations/supabase/storage.ts`):**
  - In Tauri: `tauriStorage` persists auth keys to `BaseDirectory.AppLocalData` as `${key.replace(/[^a-zA-Z0-9_-]/g, '_')}.json` via `@tauri-apps/plugin-fs`.
  - In Web: falls back to `window.localStorage`.
- **Initialization (`AuthProvider` in `src/hooks/useAuth.tsx`):**
  - Subscribes to `supabase.auth.onAuthStateChange`; when `session?.user` exists, defers `fetchProfile(userId)` (`profiles`) and `fetchRoles(userId)` (`user_roles`) via `setTimeout(..., 0)` and sets Sentry user context.
  - `initAuth()` reads `supabase.auth.getSession()`. If `navigator.onLine === false`, it trusts the cached session. If online, it validates via `supabase.auth.getUser()`, signing out only on non-network errors (ignores `'failed to fetch'`).

---

## 2. Sign-Up, Approval & Login Flows

1. **Sign Up (`Auth.tsx` -> `useAuth.signUp`):**
   - Calls `supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + '/', data: { username, tmp_id } } })`.
   - PostgreSQL trigger `on_auth_user_created` (`public.handle_new_user()`) inserts:
     - `public.profiles` with `approval_status = 'pending'`
     - `public.user_roles` with default role `'driver'`
   - If `tmpId` is supplied, the client looks up avatar URLs from TruckersMP (`api.truckersmp.com/v2/player/{tmpId}`) or TrucklineMP (`api.trucklinemp.com/users/{tmpId}`) and updates `profiles`.
2. **Approval Gate:**
   - Pending users can sign in (`ProtectedRoute` in `src/App.tsx` checks `user` only) and see `/dashboard` with a `"Pending Approval"` warning banner.
   - `LogJob.tsx`, `Telemetry.tsx`, and RLS policies on `job_logs`, `announcements`, `vtc_events`, and `event_participants` require approval (`approval_status = 'approved'`).
3. **Staff Approval & Role Management (`UserManagement.tsx` + `manage-user`):**
   - `handleApprove` / `handleReject` update `profiles.approval_status` directly from the client.
   - `handleSaveEdit` and `handleDeleteUser` call the `manage-user` Edge Function (`update_profile`, `update_email`, `update_password`, `set_roles`, `delete_user`).

---

## 3. Role-Based Access Control (RBAC) Matrix

Roles defined in `public.app_role`: `developer`, `superadmin`, `founder`, `management`, `hr`, `event_team`, `media`, `driver`.

| Capability | Frontend Check | Database RLS / Edge Function Check |
| :--- | :--- | :--- |
| **User Management (`/users`)** | `developer \| superadmin \| founder \| hr` | `user_roles` (`ALL`) + `manage-user` Edge Function (`developer \| superadmin \| founder \| hr`) |
| **Announcements (`/announcements`)** | `developer \| superadmin \| founder \| management` | `announcements` write (`developer \| superadmin \| founder \| management`) |
| **Events CRUD (`/events`)** | `isStaff` (`developer \| superadmin \| founder \| management \| hr \| event_team \| media`) | `vtc_events` write uses `public.is_staff()` (**excludes** `event_team`, `media`) |
| **System Logs (`/logs`)** | Tabs filtered by `hr` / `management` / `developer` | `system_logs` `SELECT`/`INSERT`: `developer \| founder \| management` only |
| **Developer Panel (`/developer`)** | `developer` | `app_settings` write: `developer` only |

---

## 4. Known Security & Permission Gaps (Action Items)

1. **CRITICAL — Unauthenticated Password Reset (`supabase/functions/reset-password/index.ts`):**
   - `config.toml` sets `verify_jwt = false`. The function accepts `{ email, password }`, looks up the user via `auth.admin.listUsers()`, and directly calls `auth.admin.updateUserById(user.id, { password })` **without any email link, OTP, or caller authentication**. Must be replaced with Supabase's built-in `resetPasswordForEmail` + `PASSWORD_RECOVERY` session flow (which `Auth.tsx` already listens for).
2. **HIGH — `is_staff()` Mismatch (`event_team`, `media`):**
   - `useAuth.tsx` defines `isStaff` as 7 roles including `event_team` and `media`, while SQL `public.is_staff()` only checks 5 roles (`developer`, `superadmin`, `founder`, `management`, `hr`). `event_team` users can open the Create/Edit Event UI in `Events.tsx` but will fail RLS on `vtc_events`.
3. **HIGH — `system_logs` RLS vs HR & Superadmin:**
   - Migration 3 (`20260107150303_...`) restricts `system_logs` `SELECT` & `INSERT` to `developer | founder | management`. Client-side `UserManagement.tsx` `handleApprove`/`handleReject` attempts to insert into `system_logs` when invoked by `hr` or `superadmin`, which fails RLS silently or with a 403 (`manage-user` succeeds because it uses the service role key).
4. **MEDIUM — `isApproved` Client vs DB Divergence:**
   - `useAuth.tsx` treats `isStaff` as implicitly approved (`profile?.approval_status === 'approved' || isStaff`), whereas DB `public.is_approved()` strictly checks `profiles.approval_status = 'approved'`.
5. **MEDIUM — Edge Function JWT Settings:**
   - `manage-user` has `verify_jwt = false` in `config.toml` (safe because it manually validates the Bearer JWT via `auth.getUser(token)` and checks `user_roles`). `discord-stats-share` and `vtc-events` rely on default `verify_jwt = true`.
