import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useTruckersMP, mapTruckersMPEvent } from '@/hooks/useTruckersMP';
import { useTrucklineMP } from '@/hooks/useTrucklineMP';
import { useVtcConfig } from '@/hooks/useVtcConfig';
import { Switch } from '@/components/ui/switch';
import { UnifiedEvent, VtcPlatformConfig } from '@/types/events';
import { supabase } from '@/integrations/supabase/client';
import { GlassCard, StatCard } from '@/components/layout/GlassCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useAutoUpdater } from '@/hooks/useAutoUpdater';
import { isTauri } from '@tauri-apps/api/core';
import { getVersion } from '@tauri-apps/api/app';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { Textarea } from '@/components/ui/textarea';
import { MarkdownEditor } from '@/components/ui/MarkdownEditor';
import { PlayerStats } from '@/components/developer/PlayerStats';
import * as Sentry from '@sentry/react';
import { trackEvent } from '@/lib/aptabase';
import { invoke } from '@tauri-apps/api/core';
import {
  Code,
  Upload,
  Server,
  Database,
  Users,
  Activity,
  CheckCircle,
  AlertTriangle,
  Loader2,
  Rocket,
  Globe,
  Calendar,
  MapPin,
  RefreshCw,
  Trash2,
  Bell,
  ExternalLink
} from 'lucide-react';
import { format } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import { sendNativeNotification } from '@/lib/tauri';

interface AppVersion {
  current: string;
  latest: string;
}

export default function DeveloperPanel() {
  const [version, setVersion] = useState<AppVersion | null>(null);
  const [newVersion, setNewVersion] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({
    totalUsers: 0,
    pendingUsers: 0,
    totalJobs: 0,
    totalLogs: 0,
  });
  const [systemHealth, setSystemHealth] = useState({
    database: { status: 'checking', latency: 0 },
    auth: { status: 'checking' },
    edgeFunctions: { status: 'checking' },
  });
  const [tmpEvents, setTmpEvents] = useState<UnifiedEvent[] | null>(null);
  const [tlmpEvents, setTlmpEvents] = useState<UnifiedEvent[] | null>(null);
  const [fetchingPlatform, setFetchingPlatform] = useState<'truckersmp' | 'trucklinemp' | null>(null);

  const { user, hasRole } = useAuth();
  const { getEvents, getVTCEvents: getTmpVtcEvents } = useTruckersMP();
  const { getVTCEvents: getTlmpVtcEvents } = useTrucklineMP();
  const { config: vtcConfig, updateVtcConfig, isUpdating: savingVtcConfig } = useVtcConfig();
  const [vtcForm, setVtcForm] = useState<VtcPlatformConfig>(vtcConfig);
  const { toast } = useToast();

  useEffect(() => {
    setVtcForm(vtcConfig);
  }, [vtcConfig]);
  const { isChecking, checkForUpdates } = useAutoUpdater();
  const [isDesktop, setIsDesktop] = useState(false);

  const [appVersion, setAppVersion] = useState<string>('1.0.0');

  useEffect(() => {
    setIsDesktop(isTauri());
    if (isTauri()) {
      getVersion().then(setAppVersion).catch(console.error);
    }
  }, []);

  const isDeveloper = hasRole('developer');

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: versionData } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'version')
        .single();

      if (versionData?.value) {
        setVersion(versionData.value as unknown as AppVersion);
      }

      const [
        { count: totalUsers },
        { count: pendingUsers },
        { count: totalJobs },
        { count: totalLogs },
      ] = await Promise.all([
        supabase.from('profiles').select('*', { count: 'exact', head: true }),
        supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('approval_status', 'pending'),
        supabase.from('job_logs').select('*', { count: 'exact', head: true }),
        supabase.from('system_logs').select('*', { count: 'exact', head: true }),
      ]);

      setStats({
        totalUsers: totalUsers || 0,
        pendingUsers: pendingUsers || 0,
        totalJobs: totalJobs || 0,
        totalLogs: totalLogs || 0,
      });
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const checkSystemHealth = async () => {
    // Check database
    const dbStart = Date.now();
    try {
      await supabase.from('profiles').select('id').limit(1);
      setSystemHealth(prev => ({
        ...prev,
        database: { status: 'connected', latency: Date.now() - dbStart }
      }));
    } catch {
      setSystemHealth(prev => ({ ...prev, database: { status: 'error', latency: 0 } }));
    }

    // Check auth
    try {
      const { data: { session } } = await supabase.auth.getSession();
      setSystemHealth(prev => ({
        ...prev,
        auth: { status: session ? 'active' : 'no_session' }
      }));
    } catch {
      setSystemHealth(prev => ({ ...prev, auth: { status: 'error' } }));
    }

    // Check edge functions via active manage-user endpoint
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const fetcher = isTauri() ? tauriFetch : fetch;
      const res = await fetcher(`${supabaseUrl}/functions/v1/manage-user`, { method: 'OPTIONS' });
      setSystemHealth(prev => ({
        ...prev,
        edgeFunctions: { status: res.ok ? 'ready' : 'error' }
      }));
    } catch {
      setSystemHealth(prev => ({ ...prev, edgeFunctions: { status: 'error' } }));
    }
  };

  const fetchTruckersMPEvents = async (vtcId: string): Promise<UnifiedEvent[]> => {
    const [attendingRes, hostedRes] = await Promise.allSettled([
      getEvents(vtcId),
      getTmpVtcEvents(vtcId),
    ]);
    const attending =
      attendingRes.status === 'fulfilled'
        ? attendingRes.value.map((e) => mapTruckersMPEvent(e, 'vtc_attending'))
        : [];
    const hosted =
      hostedRes.status === 'fulfilled'
        ? hostedRes.value.map((e) => mapTruckersMPEvent(e, 'vtc_hosted'))
        : [];
    return [...hosted, ...attending].sort(
      (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    );
  };

  const fetchSinglePlatform = async (platform: 'truckersmp' | 'trucklinemp') => {
    const vtcId =
      platform === 'truckersmp'
        ? vtcForm.truckersmp.vtcId.trim()
        : vtcForm.trucklinemp.vtcId.trim();

    if (!vtcId) {
      toast({
        variant: 'destructive',
        title: 'Missing VTC ID',
        description: `Enter a ${platform === 'truckersmp' ? 'TruckersMP' : 'TrucklineMP'} VTC ID first.`,
      });
      return;
    }

    setFetchingPlatform(platform);
    try {
      if (platform === 'truckersmp') {
        const events = await fetchTruckersMPEvents(vtcId);
        setTmpEvents(events);
        toast({
          title: 'TruckersMP Data Loaded',
          description: `Fetched ${events.length} events for VTC ${vtcId}.`,
        });
      } else {
        const events = await getTlmpVtcEvents(vtcId);
        setTlmpEvents(events);
        toast({
          title: 'TrucklineMP Data Loaded',
          description: `Fetched ${events.length} events for VTC ${vtcId}.`,
        });
      }
    } catch {
      toast({
        variant: 'destructive',
        title: 'Fetch Failed',
        description: `Could not load ${platform === 'truckersmp' ? 'TruckersMP' : 'TrucklineMP'} events.`,
      });
    } finally {
      setFetchingPlatform(null);
    }
  };

  const handleSaveVtcConfig = async () => {
    try {
      await updateVtcConfig(vtcForm);
      toast({
        title: 'VTC Configuration Saved',
        description: 'Events & Calendar updated with the new TruckersMP / TrucklineMP VTC IDs.',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Failed to Save VTC Config',
        description: error?.message || 'Check app_settings permissions.',
      });
    }
  };

  useEffect(() => {
    if (isDeveloper) {
      fetchData();
      checkSystemHealth();
    }
  }, [isDeveloper]);

  const handlePushUpdate = async () => {
    if (!newVersion.match(/^\d+\.\d+\.\d+$/)) {
      toast({
        variant: 'destructive',
        title: 'Invalid Version',
        description: 'Version must be in format X.Y.Z (e.g., 1.0.1)',
      });
      return;
    }

    setLoading(true);
    try {
      // Check if version record exists
      const { data: existing } = await supabase
        .from('app_settings')
        .select('id')
        .eq('key', 'version')
        .single();

      if (existing) {
        const { error } = await supabase
          .from('app_settings')
          .update({
            value: { current: version?.current || '1.0.0', latest: newVersion, release_notes: releaseNotes },
            updated_by: user?.id,
          })
          .eq('key', 'version');
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('app_settings')
          .insert({
            key: 'version',
            value: { current: '1.0.0', latest: newVersion, release_notes: releaseNotes },
            updated_by: user?.id,
          });
        if (error) throw error;
      }

      await supabase.from('system_logs').insert({
        actor_id: user?.id,
        action_type: 'version_pushed',
        details: { new_version: newVersion, old_version: version?.latest },
      });

      toast({
        title: 'Update Pushed!',
        description: `Version ${newVersion} is now available. Users will be notified on login.`,
      });

      setVersion(prev => prev ? { ...prev, latest: newVersion } : { current: '1.0.0', latest: newVersion });
      setNewVersion('');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteOldLogs = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.rpc('delete_old_system_logs');
      if (error) throw error;

      toast({ title: 'Logs Cleaned', description: 'Old system logs have been deleted.' });
      fetchData();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    } finally {
      setLoading(false);
    }
  };

  if (!isDeveloper) {
    return (
      <>
        <div className="flex items-center justify-center min-h-[60vh]">
          <GlassCard className="max-w-md text-center">
            <AlertTriangle size={48} className="mx-auto text-warning mb-4" />
            <h2 className="text-xl font-bold mb-2">Access Denied</h2>
            <p className="text-muted-foreground">
              Only developers can access this panel.
            </p>
          </GlassCard>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="space-y-8">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold gradient-text">Developer Panel</h1>
          <p className="text-muted-foreground mt-1">System management, updates, and monitoring</p>
        </div>

        {/* Version Control */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <GlassCard>
            <div className="flex items-center gap-4 mb-6">
              <div className="p-3 rounded-full bg-primary/20 text-primary">
                <Rocket size={24} />
              </div>
              <div>
                <h3 className="text-lg font-semibold">Version Control</h3>
                <p className="text-sm text-muted-foreground">Manage app versions</p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex justify-between items-center p-3 rounded-xl bg-muted/30">
                <span className="text-muted-foreground">Current Installed Version</span>
                <span className="font-mono text-primary">{appVersion}</span>
              </div>
              <div className="flex justify-between items-center p-3 rounded-xl bg-muted/30">
                <span className="text-muted-foreground">Latest Hub Version</span>
                <span className="font-mono text-primary">{version?.latest || '1.0.0'}</span>
              </div>

              {appVersion !== version?.latest && version?.latest && (
                <div className="p-3 rounded-xl bg-warning/20 text-warning text-sm">
                  <AlertTriangle size={16} className="inline mr-2" />
                  Update available! Users will be notified on login.
                </div>
              )}

              {isDesktop && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => checkForUpdates(true)}
                  disabled={isChecking}
                  className="w-full mt-2 rounded-full border-primary/30 hover:bg-primary/20"
                >
                  {isChecking ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  ) : (
                    <RefreshCw size={14} className="mr-2" />
                  )}
                  Check for Updates
                </Button>
              )}
            </div>
          </GlassCard>

          <GlassCard>
            <div className="flex items-center gap-4 mb-6">
              <div className="p-3 rounded-full bg-primary/20 text-primary">
                <Upload size={24} />
              </div>
              <div>
                <h3 className="text-lg font-semibold">Push Update</h3>
                <p className="text-sm text-muted-foreground">Release new version to all users</p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="newVersion">New Version Number</Label>
                <Input
                  id="newVersion"
                  placeholder="e.g., 1.0.1"
                  value={newVersion}
                  onChange={(e) => setNewVersion(e.target.value)}
                  className="glass-input font-mono"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="releaseNotes">Release Notes (Markdown)</Label>
                <MarkdownEditor
                  id="releaseNotes"
                  placeholder="What's new in this version? Use toolbar or shortcuts (Ctrl+B, Ctrl+I, Ctrl+U)..."
                  value={releaseNotes}
                  onChange={setReleaseNotes}
                  minHeight="140px"
                />
                <p className="text-xs text-muted-foreground">
                  Format: X.Y.Z. Users will see release notes on next login. Markdown, bold, italic &amp; underline supported.
                </p>
              </div>
              <Button
                onClick={handlePushUpdate}
                disabled={loading || !newVersion}
                className="w-full rounded-full neon-glow"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <Rocket className="w-4 h-4 mr-2" />
                )}
                Push Update
              </Button>
            </div>
          </GlassCard>
        </div>

        {/* System Stats */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Skeleton className="h-28 sm:h-32 w-full rounded-2xl" />
            <Skeleton className="h-28 sm:h-32 w-full rounded-2xl" />
            <Skeleton className="h-28 sm:h-32 w-full rounded-2xl" />
            <Skeleton className="h-28 sm:h-32 w-full rounded-2xl" />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Users"
              value={stats.totalUsers}
              icon={<Users size={24} />}
            />
            <StatCard
              title="Pending Approvals"
              value={stats.pendingUsers}
              icon={<AlertTriangle size={24} />}
            />
            <StatCard
              title="Total Jobs Logged"
              value={stats.totalJobs}
              icon={<Database size={24} />}
            />
            <StatCard
              title="System Logs"
              value={stats.totalLogs}
              icon={<Activity size={24} />}
              subtitle={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDeleteOldLogs}
                  className="text-xs p-0 h-auto text-muted-foreground hover:text-destructive"
                >
                  <Trash2 size={12} className="mr-1" /> Clean old logs
                </Button>
              }
            />
          </div>
        )}

        {/* Player Statistics */}
        <div className="mt-8">
          <PlayerStats />
        </div>

        {/* System Health */}
        <GlassCard>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <Server size={20} className="text-primary" />
              System Health
            </h3>
            <Button variant="ghost" size="sm" onClick={checkSystemHealth}>
              <RefreshCw size={16} className="mr-2" />
              Refresh
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="flex items-center gap-3 p-4 rounded-xl bg-muted/30">
              {systemHealth.database.status === 'connected' ? (
                <CheckCircle className="text-primary" size={24} />
              ) : systemHealth.database.status === 'checking' ? (
                <Loader2 className="text-muted-foreground animate-spin" size={24} />
              ) : (
                <AlertTriangle className="text-destructive" size={24} />
              )}
              <div>
                <p className="font-medium">Database</p>
                <p className="text-sm text-muted-foreground">
                  {systemHealth.database.status === 'connected'
                    ? `Connected (${systemHealth.database.latency}ms)`
                    : systemHealth.database.status}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-4 rounded-xl bg-muted/30">
              {systemHealth.auth.status === 'active' ? (
                <CheckCircle className="text-primary" size={24} />
              ) : systemHealth.auth.status === 'checking' ? (
                <Loader2 className="text-muted-foreground animate-spin" size={24} />
              ) : (
                <AlertTriangle className="text-warning" size={24} />
              )}
              <div>
                <p className="font-medium">Authentication</p>
                <p className="text-sm text-muted-foreground capitalize">{systemHealth.auth.status.replace('_', ' ')}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-4 rounded-xl bg-muted/30">
              {systemHealth.edgeFunctions.status === 'ready' ? (
                <CheckCircle className="text-primary" size={24} />
              ) : systemHealth.edgeFunctions.status === 'checking' ? (
                <Loader2 className="text-muted-foreground animate-spin" size={24} />
              ) : (
                <AlertTriangle className="text-destructive" size={24} />
              )}
              <div>
                <p className="font-medium">Edge Functions</p>
                <p className="text-sm text-muted-foreground capitalize">{systemHealth.edgeFunctions.status}</p>
              </div>
            </div>
          </div>
        </GlassCard>

        {/* Runtime VTC Platform Configuration */}
        <GlassCard className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-full bg-primary/20 text-primary">
                <Globe size={24} />
              </div>
              <div>
                <h3 className="text-lg font-semibold">VTC Platform Configuration</h3>
                <p className="text-sm text-muted-foreground">
                  Change TruckersMP & TrucklineMP VTC IDs at runtime (persisted in Supabase app_settings)
                </p>
              </div>
            </div>
            <Button onClick={handleSaveVtcConfig} disabled={savingVtcConfig} className="rounded-full">
              {savingVtcConfig && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Save VTC Config
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-4 rounded-xl bg-muted/20 border border-border/40 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium">TruckersMP</h4>
                  <p className="text-xs text-muted-foreground">VTC Hosted & Attending Convoys</p>
                </div>
                <Switch
                  checked={vtcForm.truckersmp.enabled}
                  onCheckedChange={(checked) =>
                    setVtcForm((prev) => ({
                      ...prev,
                      truckersmp: { ...prev.truckersmp, enabled: checked },
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dev-tmp-vtc-id">TruckersMP VTC ID</Label>
                <Input
                  id="dev-tmp-vtc-id"
                  value={vtcForm.truckersmp.vtcId}
                  onChange={(e) =>
                    setVtcForm((prev) => ({
                      ...prev,
                      truckersmp: { ...prev.truckersmp, vtcId: e.target.value },
                    }))
                  }
                  placeholder="76045"
                  className="glass-input"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <a
                  href={`https://api.truckersmp.com/v2/vtc/${encodeURIComponent(vtcForm.truckersmp.vtcId.trim() || '76045')}/events`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-blue-400 hover:underline inline-flex items-center gap-1 truncate max-w-[240px]"
                  title="Open TruckersMP API endpoint"
                >
                  <ExternalLink size={12} className="shrink-0" />
                  <span className="truncate">
                    api.truckersmp.com/v2/vtc/{vtcForm.truckersmp.vtcId.trim() || '{id}'}/events
                  </span>
                </a>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={fetchingPlatform !== null || !vtcForm.truckersmp.vtcId.trim()}
                  onClick={() => fetchSinglePlatform('truckersmp')}
                  className="rounded-full h-8 text-xs"
                >
                  {fetchingPlatform === 'truckersmp' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                  ) : (
                    <RefreshCw size={13} className="mr-1.5" />
                  )}
                  Fetch Data
                </Button>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-muted/20 border border-border/40 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium">TrucklineMP</h4>
                  <p className="text-xs text-muted-foreground">VTC Events API Feed</p>
                </div>
                <Switch
                  checked={vtcForm.trucklinemp.enabled}
                  onCheckedChange={(checked) =>
                    setVtcForm((prev) => ({
                      ...prev,
                      trucklinemp: { ...prev.trucklinemp, enabled: checked },
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dev-tlmp-vtc-id">TrucklineMP VTC ID</Label>
                <Input
                  id="dev-tlmp-vtc-id"
                  value={vtcForm.trucklinemp.vtcId}
                  onChange={(e) =>
                    setVtcForm((prev) => ({
                      ...prev,
                      trucklinemp: { ...prev.trucklinemp, vtcId: e.target.value },
                    }))
                  }
                  placeholder="Enter TrucklineMP VTC ID"
                  className="glass-input"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <a
                  href={`https://api.trucklinemp.com/vtcs/${encodeURIComponent(vtcForm.trucklinemp.vtcId.trim() || '1')}/events`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-emerald-400 hover:underline inline-flex items-center gap-1 truncate max-w-[240px]"
                  title="Open TrucklineMP API endpoint"
                >
                  <ExternalLink size={12} className="shrink-0" />
                  <span className="truncate">
                    api.trucklinemp.com/vtcs/{vtcForm.trucklinemp.vtcId.trim() || '{id}'}/events
                  </span>
                </a>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={fetchingPlatform !== null || !vtcForm.trucklinemp.vtcId.trim()}
                  onClick={() => fetchSinglePlatform('trucklinemp')}
                  className="rounded-full h-8 text-xs"
                >
                  {fetchingPlatform === 'trucklinemp' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                  ) : (
                    <RefreshCw size={13} className="mr-1.5" />
                  )}
                  Fetch Data
                </Button>
              </div>
            </div>
          </div>

          {(tmpEvents !== null || tlmpEvents !== null) && (
            <div className="mt-6 pt-6 border-t border-border/40 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-medium text-sm">Fetched Events Preview</h4>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  {tmpEvents !== null && (
                    <span className="text-blue-400">TruckersMP: {tmpEvents.length}</span>
                  )}
                  {tlmpEvents !== null && (
                    <span className="text-emerald-400">TrucklineMP: {tlmpEvents.length}</span>
                  )}
                </div>
              </div>

              {[...(tmpEvents || []), ...(tlmpEvents || [])].length > 0 ? (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {[...(tmpEvents || []), ...(tlmpEvents || [])]
                    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())
                    .slice(0, 12)
                    .map(event => (
                      <div key={`${event.platform}-${event.id}`} className="flex items-center gap-4 p-3 rounded-xl bg-muted/20">
                        <Calendar className="text-primary shrink-0" size={18} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                event.platform === 'trucklinemp'
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : 'bg-blue-500/20 text-blue-400'
                              }`}
                            >
                              {event.platform === 'trucklinemp' ? 'TLMP' : 'TMP'}
                            </span>
                            <p className="font-medium text-sm truncate">{event.title}</p>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                            <MapPin size={12} />
                            <span>{event.departureCity} → {event.arrivalCity}</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs text-primary">{event.startTime ? format(new Date(event.startTime), 'MMM dd') : 'TBA'}</p>
                          <p className="text-xs text-muted-foreground">{event.participantCount} confirmed</p>
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-muted/20 text-center text-sm text-muted-foreground">
                  No events returned for that VTC ID.
                </div>
              )}
            </div>
          )}
        </GlassCard>

        <GlassCard className="mt-8 border-red-500/50 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10 pointer-events-none">
            <Activity size={100} className="text-red-500" />
          </div>
          <h3 className="text-lg font-semibold text-red-400 mb-4 flex items-center gap-2 relative z-10">
            <AlertTriangle size={20} />
            Telemetry Testing
          </h3>
          <div className="flex flex-wrap gap-4 relative z-10">
            <Button
              variant="destructive"
              onClick={() => {
                const err = new Error("Sentry Test Error from Dev Panel");
                Sentry.captureException(err);
                toast({ title: "Sentry Error Logged", description: "Event has been captured by Sentry." });
              }}
            >
              Trigger Sentry Error
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                trackEvent("test_event")
                  .then(() => toast({ title: "Test Event Sent", description: "Event successfully sent to Aptabase." }))
                  .catch(err => toast({ variant: "destructive", title: "Aptabase Error", description: String(err) }));
              }}
            >
              Send Aptabase Event
            </Button>
            <Button
              variant="outline"
              className="border-primary/50 hover:bg-primary/10 text-primary"
              onClick={async () => {
                try {
                  await sendNativeNotification(
                    "MY HUB - Test Notification",
                    "This is a test notification. Event reminders and desktop alerts are working!"
                  );
                  toast({
                    title: "Test Notification Dispatched",
                    description: "Check your Windows notifications / taskbar banner.",
                  });
                } catch (err: any) {
                  toast({
                    variant: "destructive",
                    title: "Notification Failed",
                    description: err?.message || String(err),
                  });
                }
              }}
            >
              <Bell className="w-4 h-4 mr-2" />
              Send Test Notification
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                invoke('open_devtools').catch(err =>
                  toast({ variant: "destructive", title: "DevTools Error", description: String(err) })
                );
              }}
            >
              <Code className="w-4 h-4 mr-2" />
              Open DevTools
            </Button>
          </div>
        </GlassCard>
      </div>
    </>
  );
}
