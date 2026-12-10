# Database Architecture & Schema

> **Cloud Database:** Supabase PostgreSQL (`project_id = "kmaiqezwmmpmprpektvc"`)
> **Migrations Directory:** `methvtchub/supabase/migrations/` (8 migration files)
> **Local Desktop Database:** SQLite (`sqlite:meth_logs.db`) via `@tauri-apps/plugin-sql`

---

## 1. Entity Relationship Overview

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "user_id (CASCADE)"
    AUTH_USERS ||--o{ USER_ROLES : "user_id (CASCADE)"
    AUTH_USERS ||--o{ JOB_LOGS : "user_id (CASCADE)"
    AUTH_USERS ||--o{ SYSTEM_LOGS : "actor_id / target_user_id"
    AUTH_USERS ||--o{ VTC_EVENTS : "created_by (SET NULL)"
    AUTH_USERS ||--o{ EVENT_PARTICIPANTS : "user_id (CASCADE)"
    VTC_EVENTS ||--o{ EVENT_PARTICIPANTS : "event_id (CASCADE)"
    AUTH_USERS ||--o{ APP_SETTINGS : "updated_by"
```

---

## 2. Migration Timeline (`supabase/migrations/`)

| Order | File | Summary |
| :--- | :--- | :--- |
| 1 | `20260107143424_bd7db201-fb7c-4de6-bddf-b12737ab570d.sql` | Enums (`app_role`, `approval_status`), `profiles`, `user_roles`, `job_logs`, `system_logs`, `app_settings`, RLS policies, helper/RPC functions, triggers, seed `version` row. |
| 2 | `20260107143438_18840ac2-601a-4f4f-9834-44b1abfacb46.sql` | Hardens `handle_new_user()` and `update_updated_at_column()` with `SET search_path = ''`. |
| 3 | `20260107150303_3c425d63-3ca9-4a23-ac9b-07f05589da15.sql` | Enables `pg_cron`, adds `delete_old_system_logs()`, schedules hourly cleanup (`0 * * * *`), tightens `system_logs` RLS to `developer \| founder \| management`. |
| 4 | `20260108085903_08282bfc-a3c6-4658-bce7-a4b2e054cd59.sql` | Adds `announcements` table, `idx_announcements_active`, RLS policies, and updates `user_roles` `"HR and above can manage roles"` with `WITH CHECK`. |
| 5 | `20260109043531_dde8a7b6-4a57-4333-99ef-a2ea7c106826.sql` | Adds `vtc_events`, `event_participants`, RLS policies, and `update_vtc_events_updated_at` trigger. |
| 6 | `20260315000000_add_telemetry_fields.sql` | Adds `job_id`, `planned_distance_km`, `status`, unique `(user_id, job_id)`, and `idx_job_logs_job_id` to `job_logs`. |
| 7 | `20260315000001_enhanced_telemetry_schema.sql` | Adds truck/trailer IDs, 5 granular damage columns, `avg_fuel_consumption`, `is_special_transport`, and `job_market` to `job_logs`. |
| 8 | `20260428000000_add_reconnect_flags.sql` | Adds `had_reconnect`, `reconnect_count`, `used_ferry` to `job_logs`. |

---

## 3. PostgreSQL Enums & Tables (All RLS Enabled)

### Enums (`public`)
- `public.app_role`: `'developer' | 'superadmin' | 'founder' | 'management' | 'hr' | 'event_team' | 'media' | 'driver'`
- `public.approval_status`: `'pending' | 'approved' | 'rejected'`

### `public.profiles`
| Column | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `user_id` | `UUID` | `REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE` | |
| `username` | `TEXT` | `NOT NULL UNIQUE` | |
| `email` | `TEXT` | `NOT NULL` | |
| `tmp_id` | `TEXT` | Nullable | TruckersMP ID |
| `avatar_url` | `TEXT` | Nullable | |
| `approval_status` | `approval_status` | `DEFAULT 'pending'` | |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT now()` | Auto-updated by trigger |

> **Schema Drift Warning:** `src/integrations/supabase/types.ts` (lines 171–172), `src/hooks/usePresence.ts`, and `src/App.tsx` also reference `last_seen: string | null` and `is_online: boolean | null` on `profiles`. No migration in `supabase/migrations/` defines those two columns.

### `public.user_roles`
| Column | Type | Constraints / Default |
| :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` |
| `user_id` | `UUID` | `REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL` |
| `role` | `app_role` | `NOT NULL` |
| `assigned_at` | `TIMESTAMPTZ` | `DEFAULT now()` |
| `assigned_by` | `UUID` | `REFERENCES auth.users(id)` |
| — | `UNIQUE` | `(user_id, role)` |

### `public.job_logs`
| Column | Type | Constraints / Default | Added In |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Mig 1 |
| `user_id` | `UUID` | `REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL` | Mig 1 |
| `distance_km` | `DECIMAL(10,2)` | `NOT NULL DEFAULT 0` | Mig 1 |
| `cargo_type` | `TEXT` | Nullable | Mig 1 |
| `cargo_weight` | `DECIMAL(10,2)` | Nullable | Mig 1 |
| `fuel_consumed` | `DECIMAL(10,2)` | `DEFAULT 0` | Mig 1 |
| `income` | `DECIMAL(12,2)` | `DEFAULT 0` | Mig 1 |
| `expenses` | `DECIMAL(12,2)` | `DEFAULT 0` | Mig 1 |
| `damage_percent` | `DECIMAL(5,2)` | `DEFAULT 0` | Mig 1 |
| `origin_city` | `TEXT` | Nullable | Mig 1 |
| `destination_city` | `TEXT` | Nullable | Mig 1 |
| `delivery_date` | `TIMESTAMPTZ` | `DEFAULT now()` | Mig 1 |
| `notes` | `TEXT` | Nullable | Mig 1 |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT now()` | Mig 1 |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT now()` | Mig 1 |
| `job_id` | `TEXT` | Nullable; `UNIQUE (user_id, job_id)` (`job_logs_user_id_job_id_key`) | Mig 6 |
| `planned_distance_km` | `DECIMAL(10,2)` | `DEFAULT 0` | Mig 6 |
| `status` | `TEXT` | `DEFAULT 'delivered'` | Mig 6 |
| `truck_id` / `truck_name` / `trailer_id` | `TEXT` | Nullable | Mig 7 |
| `engine_damage_percent` / `transmission_damage_percent` / `chassis_damage_percent` / `wheels_damage_percent` / `trailer_damage_percent` | `DECIMAL(5,2)` | `DEFAULT 0` | Mig 7 |
| `avg_fuel_consumption` | `DECIMAL(10,2)` | `DEFAULT 0` | Mig 7 |
| `is_special_transport` | `BOOLEAN` | `DEFAULT false` | Mig 7 |
| `job_market` | `TEXT` | Nullable | Mig 7 |
| `had_reconnect` | `BOOLEAN` | `DEFAULT false` | Mig 8 |
| `reconnect_count` | `INTEGER` | `DEFAULT 0` | Mig 8 |
| `used_ferry` | `BOOLEAN` | `DEFAULT false` | Mig 8 |

- **Index:** `idx_job_logs_job_id ON public.job_logs(job_id)`
- **TypeScript Drift Warning:** Columns from Migrations 6–8 are not yet regenerated in `src/integrations/supabase/types.ts`.

### `public.system_logs`
- `id` (`UUID PK`), `actor_id` (`UUID -> auth.users`), `action_type` (`TEXT NOT NULL`), `target_user_id` (`UUID -> auth.users`), `details` (`JSONB`), `created_at` (`TIMESTAMPTZ DEFAULT now()`).

### `public.app_settings`
- `id` (`UUID PK`), `key` (`TEXT UNIQUE NOT NULL`), `value` (`JSONB`), `updated_at` (`TIMESTAMPTZ DEFAULT now()`), `updated_by` (`UUID -> auth.users`).
- Seeded row: `key = 'version'`, `value = '{"current": "1.0.0", "latest": "1.0.0"}'`.
- Runtime row used by `useVtcConfig`: `key = 'vtc_config'`.

### `public.announcements`
- `id` (`UUID PK`), `title` (`TEXT NOT NULL`), `content` (`TEXT NOT NULL`), `priority` (`TEXT DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent'))`), `created_by` (`UUID NOT NULL`), `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`), `expires_at` (`TIMESTAMPTZ`), `is_active` (`BOOLEAN DEFAULT true`).
- **Index:** `idx_announcements_active ON public.announcements (is_active, created_at DESC)`.

### `public.vtc_events`
- `id` (`UUID PK`), `title` (`TEXT NOT NULL`), `description` (`TEXT`), `event_type` (`TEXT NOT NULL DEFAULT 'convoy'`), `game` (`TEXT NOT NULL DEFAULT 'ETS2'`), `departure_city` (`TEXT NOT NULL`), `departure_location` (`TEXT`), `arrival_city` (`TEXT NOT NULL`), `arrival_location` (`TEXT`), `start_time` (`TIMESTAMPTZ NOT NULL`), `meetup_time` (`TIMESTAMPTZ`), `server_name` (`TEXT`), `required_dlcs` (`TEXT[]`), `max_participants` (`INTEGER`), `banner_url` (`TEXT`), `route_url` (`TEXT`), `status` (`TEXT NOT NULL DEFAULT 'upcoming'`), `created_by` (`UUID -> auth.users ON DELETE SET NULL`), `created_at`, `updated_at`.

### `public.event_participants`
- `id` (`UUID PK`), `event_id` (`UUID -> vtc_events ON DELETE CASCADE NOT NULL`), `user_id` (`UUID -> auth.users ON DELETE CASCADE NOT NULL`), `status` (`TEXT NOT NULL DEFAULT 'confirmed'`), `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`).
- Constraint: `UNIQUE(event_id, user_id)`.

---

## 4. Database Functions, Triggers & Cron

| Object | Type | Purpose |
| :--- | :--- | :--- |
| `public.has_role(_user_id, _role)` | `STABLE SECURITY DEFINER` | Checks if user holds `_role` in `user_roles`. |
| `public.is_staff(_user_id)` | `STABLE SECURITY DEFINER` | Checks `role IN ('developer','superadmin','founder','management','hr')`. |
| `public.is_approved(_user_id)` | `STABLE SECURITY DEFINER` | Checks `profiles.approval_status = 'approved'`. |
| `public.update_updated_at_column()` | Trigger Fn | Updates `NEW.updated_at = now()` (`search_path = ''`). |
| `public.handle_new_user()` | Trigger Fn | `AFTER INSERT ON auth.users`: creates `profiles` row + `'driver'` in `user_roles`. |
| `public.get_fleet_stats()` | RPC (`SECURITY DEFINER`) | Aggregates `job_logs` totals + approved driver count as JSON. |
| `public.get_leaderboard(limit_count INT DEFAULT 10)` | RPC (`SECURITY DEFINER`) | Top approved drivers ordered by `total_distance DESC`. |
| `public.delete_old_system_logs()` | RPC (`SECURITY DEFINER`) | Deletes `system_logs` where `created_at < now() - interval '2 days'`. |
| `cleanup-old-system-logs` | `pg_cron` (`0 * * * *`) | Runs `SELECT public.delete_old_system_logs();` hourly. |

- **Triggers:** `update_profiles_updated_at`, `update_job_logs_updated_at`, `update_vtc_events_updated_at`, `on_auth_user_created`.

---

## 5. Effective RLS Summary

| Table | Read (`SELECT`) | Write (`INSERT` / `UPDATE` / `DELETE`) |
| :--- | :--- | :--- |
| `profiles` | Own profile OR `is_staff()` | Insert own on signup; update own OR `is_staff()` |
| `user_roles` | Own roles OR `is_staff()` | `ALL`: `developer \| superadmin \| founder \| hr` (via `USING` & `WITH CHECK`) |
| `job_logs` | Own logs OR `is_staff()` | Insert own if `is_approved()`; update/delete own within 24h; staff can update any |
| `system_logs` | `developer \| founder \| management` | Insert: `developer \| founder \| management` |
| `app_settings` | All `authenticated` (`USING (true)`) | `ALL`: `developer` only |
| `announcements` | `is_approved()` AND `is_active = true` | Insert/Update/Delete: `developer \| superadmin \| founder \| management` |
| `vtc_events` | `is_approved()` | Insert/Update/Delete: `is_staff()` |
| `event_participants` | `is_approved()` | Insert own if `is_approved()`; update/delete own |

---

## 6. Local Desktop SQLite Schema (`sqlite:meth_logs.db`)

Managed in `src/hooks/useLocalDb.tsx` and read for local analytics merging in `src/hooks/useFleetStats.tsx`:

```sql
CREATE TABLE IF NOT EXISTS job_logs_queue (
  id TEXT PRIMARY KEY,
  job_data TEXT,
  synced INTEGER DEFAULT 0,
  completed_at TEXT
);
```

- `job_data` stores serialized JSON payload matching `job_logs` columns.
- Legacy non-UUID IDs (`job.id.length !== 36`) are purged during `syncJobsToSupabase()`.
- `checkPendingCount()` polls `WHERE synced = 0` every `5000ms`.
