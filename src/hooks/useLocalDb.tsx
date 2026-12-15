import { useCallback, useState, useRef, useEffect } from 'react';
import Database from '@tauri-apps/plugin-sql';
import { supabase } from '@/integrations/supabase/client';
import { trackEvent } from "@/lib/aptabase";

export interface LocalJob {
  id: string; // The job_id or a local guid
  job_data: string; // JSON string of the prepared job data
  synced: number; // 0 for false, 1 for true
  completed_at: string;
}

// Ensure unique instance of DB
let dbInstance: Database | null = null;

export function useLocalDb() {
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(() => {
    try {
      const saved = localStorage.getItem('titan_last_synced_at');
      return saved ? new Date(saved) : new Date();
    } catch {
      return new Date();
    }
  });

  const initDb = async () => {
    if (dbInstance) return dbInstance;
    try {
      const db = await Database.load('sqlite:meth_logs.db');
      await db.execute(`
        CREATE TABLE IF NOT EXISTS job_logs_queue (
          id TEXT PRIMARY KEY,
          job_data TEXT,
          synced INTEGER DEFAULT 0,
          completed_at TEXT
        )
      `);
      dbInstance = db;
      return db;
    } catch (e) {
      console.error('Titan Omega: Failed to initialize local SQLite DB:', e);
      return null;
    }
  };

  const checkPendingCount = useCallback(async () => {
    try {
      const db = await initDb();
      if (!db) return 0;
      const rows = await db.select<{ count: number }[]>(
        'SELECT count(*) as count FROM job_logs_queue WHERE synced = 0'
      );
      const count = rows && rows.length > 0 ? Number(rows[0].count) || 0 : 0;
      setPendingCount(count);
      return count;
    } catch {
      return 0;
    }
  }, []);

  useEffect(() => {
    checkPendingCount();
    const interval = setInterval(checkPendingCount, 5000);
    return () => clearInterval(interval);
  }, [checkPendingCount]);

  const saveJobLocally = useCallback(async (jobData: Record<string, any>) => {
    const db = await initDb();
    if (!db) return false;

    try {
      const jobId = jobData.job_id;
      const jobJson = JSON.stringify(jobData);
      const timestamp = new Date().toISOString();

      await db.execute(
        `INSERT OR REPLACE INTO job_logs_queue (id, job_data, synced, completed_at) 
         VALUES ($1, $2, 0, $3)`,
        [jobId, jobJson, timestamp]
      );

      console.log(`[Offline Sync] Job ${jobId} saved securely to local DB.`);
      checkPendingCount();
      return true;
    } catch (e) {
      console.error('Titan Omega: Failed to save job locally:', e);
      return false;
    }
  }, [checkPendingCount]);

  const isSyncingRef = useRef(false);

  const syncJobsToSupabase = useCallback(async () => {
    if (isSyncingRef.current) return;
    isSyncingRef.current = true;
    setIsSyncing(true);

    const db = await initDb();
    if (!db) {
      setIsSyncing(false);
      return;
    }

    try {
      const pendingJobs = await db.select<LocalJob[]>(
        'SELECT * FROM job_logs_queue WHERE synced = 0'
      );

      if (pendingJobs.length === 0) {
        setIsSyncing(false);
        const now = new Date();
        setLastSyncedAt(now);
        try { localStorage.setItem('titan_last_synced_at', now.toISOString()); } catch {}
        setPendingCount(0);
        return; // Nothing to sync
      }

      console.log(`[Offline Sync] Found ${pendingJobs.length} jobs to push to Supabase.`);

      for (const job of pendingJobs) {
        try {
          // Auto-cleanup legacy non-UUID jobs that are stuck in the SQLite queue
          if (job.id.length !== 36) {
            console.warn(`[Offline Sync] Dropping stuck legacy job: ${job.id}`);
            await db.execute('DELETE FROM job_logs_queue WHERE id = $1', [job.id]);
            continue;
          }

          const rawJob = JSON.parse(job.job_data);

          const supabasePayload = {
            id: rawJob.job_id,
            user_id: rawJob.user_id,
            origin_city: rawJob.origin_city,
            destination_city: rawJob.destination_city,
            distance_km: rawJob.distance_km,
            cargo_type: rawJob.cargo_type,
            cargo_weight: rawJob.cargo_weight,
            fuel_consumed: rawJob.fuel_consumed,
            income: rawJob.income,
            expenses: rawJob.expenses,
            damage_percent: rawJob.damage_percent,
            notes: rawJob.notes,
            delivery_date: rawJob.delivery_date,
            job_id: rawJob.job_id,
            planned_distance_km: rawJob.planned_distance_km,
            status: rawJob.status,
            revenue: rawJob.revenue,
            xp_earned: rawJob.xp_earned,
            auto_park: rawJob.auto_park,
            auto_load: rawJob.auto_load,
            fine_amount: rawJob.fine_amount,
            job_market: rawJob.job_market,
            mp_time_offset: rawJob.mp_time_offset,
            truck_id: rawJob.truck_id,
            truck_name: rawJob.truck_name,
            trailer_id: rawJob.trailer_id,
            avg_fuel_consumption: rawJob.avg_fuel_consumption,
            is_special_transport: rawJob.is_special_transport,
            had_reconnect: rawJob.had_reconnect || false,
            reconnect_count: rawJob.reconnect_count || 0,
            used_ferry: rawJob.used_ferry || false,
            toll_amount: rawJob.toll_amount || 0,
            repair_amount: rawJob.repair_amount || 0,
            ferry_amount: rawJob.ferry_amount || 0,
            train_amount: rawJob.train_amount || 0,
          };

          const { error } = await supabase
            .from('job_logs')
            .upsert(supabasePayload, { onConflict: 'id' });

          if (error) {
            console.error(`Failed to sync job ${job.id} to Supabase:`, error);
            trackEvent('job_sync_failed', { reason: error.message });
          } else {
            console.log(`Job ${job.id} synced successfully.`);
            // Mark as synced locally
            await db.execute(
              'UPDATE job_logs_queue SET synced = 1 WHERE id = $1',
              [job.id]
            );
          }
        } catch (jobErr) {
          console.error(`Error processing local job ${job.id}:`, jobErr);
          trackEvent('job_sync_failed', { reason: String(jobErr) });
        }
      }

      const now = new Date();
      setLastSyncedAt(now);
      try { localStorage.setItem('titan_last_synced_at', now.toISOString()); } catch {}
      // Prune synced queue entries older than 7 days to keep local SQLite lean
      await db.execute(
        `DELETE FROM job_logs_queue WHERE synced = 1 AND completed_at < datetime('now', '-7 days')`
      );
      await checkPendingCount();
    } catch (e) {
      console.error('Titan Omega: Batch sync failed:', e);
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  }, [checkPendingCount]);

  return {
    saveJobLocally,
    syncJobsToSupabase,
    isSyncing,
    pendingCount,
    lastSyncedAt,
    checkPendingCount
  };
}
