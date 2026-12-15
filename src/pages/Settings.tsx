import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useBrightness } from '@/hooks/useBrightness';
import { useChartAnimations } from '@/hooks/useChartAnimations';
import { supabase } from '@/integrations/supabase/client';
import { GlassCard } from '@/components/layout/GlassCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useToast } from '@/hooks/use-toast';
import { useUIStore } from '@/stores/appStore';
import { useAutoUpdater } from '@/hooks/useAutoUpdater';
import { useTruckersMP } from '@/hooks/useTruckersMP';
import { useTrucklineMP } from '@/hooks/useTrucklineMP';
import { isTauri, setAlwaysOnTop, setOverlayMode } from '@/lib/tauri';
import { PageTransition } from '@/components/transitions/PageTransition';
import { useEffectiveAvatar, processImageFile, AvatarSource } from '@/lib/avatarStorage';
import { cn } from '@/lib/utils';
import { resolveResource } from '@tauri-apps/api/path';
import { getVersion } from '@tauri-apps/api/app';
import { exists, copyFile, mkdir } from '@tauri-apps/plugin-fs';
import { open } from '@tauri-apps/plugin-dialog';
import {
  User,
  Mail,
  Truck,
  Save,
  Loader2,
  Shield,
  Key,
  Sun,
  Moon,
  RotateCcw,
  Bell,
  Layers,
  Monitor,
  Cpu,
  RefreshCw,
  FolderOpen,
  Download,
  CheckCircle,
  Upload,
  Trash2,
  Camera,
  Image as ImageIcon
} from 'lucide-react';

export default function Settings() {
  const { user, profile, roles } = useAuth();
  const { brightness, setBrightness, resetBrightness, MIN_BRIGHTNESS, MAX_BRIGHTNESS } = useBrightness();
  const [chartAnimations, setChartAnimations] = useChartAnimations();
  const [loading, setLoading] = useState(false);
  const [fetchingAvatar, setFetchingAvatar] = useState<'tmp' | 'tlmp' | null>(null);
  const [tmpId, setTmpId] = useState(profile?.tmp_id || '');
  const [tlmpId, setTlmpId] = useState<string>(() => {
    const meta = (user?.user_metadata as any)?.tlmp_id;
    if (typeof meta === 'string' && meta) return meta;
    try {
      return localStorage.getItem('hub_tlmp_id') || '';
    } catch {
      return '';
    }
  });
  const { toast } = useToast();
  const { isChecking, checkForUpdates } = useAutoUpdater();
  const { fetchPlayerAvatar } = useTruckersMP();
  const { fetchPlayerAvatar: fetchTrucklineAvatar } = useTrucklineMP();

  // Zustand store for UI settings
  const {
    notificationsEnabled,
    setNotificationsEnabled,
    overlayMode,
    setOverlayMode: setOverlayModeStore,
    alwaysOnTop,
    setAlwaysOnTop: setAlwaysOnTopStore
  } = useUIStore();

  const [isDesktop, setIsDesktop] = useState(false);
  const [pluginInstalled, setPluginInstalled] = useState(false);
  const [installingPlugin, setInstallingPlugin] = useState(false);
  const [appVersion, setAppVersion] = useState<string>('');

  // Local Avatar State & Cache
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [tmpAvatarUrl, setTmpAvatarUrl] = useState<string | null>(profile?.avatar_url || null);

  useEffect(() => {
    const metaTlmp = (user?.user_metadata as any)?.tlmp_id;
    if (typeof metaTlmp === 'string' && metaTlmp) {
      setTlmpId(metaTlmp);
    }
  }, [user?.user_metadata]);

  useEffect(() => {
    if (profile?.avatar_url && !profile.avatar_url.includes('asset.localhost')) {
      setTmpAvatarUrl(profile.avatar_url);
    } else if (profile?.tmp_id) {
      fetchPlayerAvatar(profile.tmp_id, profile.user_id).then((url) => {
        if (url) setTmpAvatarUrl(url);
      });
    }
  }, [profile?.avatar_url, profile?.tmp_id, profile?.user_id, fetchPlayerAvatar]);

  const {
    effectiveAvatar,
    source: avatarSource,
    hasLocalPhoto,
    setSource: setAvatarSource,
    saveLocalPhoto,
    deleteLocalPhoto
  } = useEffectiveAvatar(user?.id, tmpAvatarUrl);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setUploadingPhoto(true);
    try {
      const dataUrl = await processImageFile(file);
      saveLocalPhoto(dataUrl);
      toast({
        title: 'Profile Photo Uploaded',
        description: 'Photo saved to your local device cache. Your Supabase profile remains unchanged.',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Upload Failed',
        description: err?.message || 'Could not process selected image.',
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    deleteLocalPhoto();
    toast({
      title: 'Local Photo Removed',
      description: 'Locally cached profile photo removed. Showing TruckersMP fallback avatar.',
    });
  };

  const handleSourceChange = (newSource: AvatarSource) => {
    setAvatarSource(newSource);
    toast({
      title: 'Avatar Source Updated',
      description:
        newSource === 'local'
          ? 'Using locally cached photo (immune to HR edits).'
          : 'Using TruckersMP photo (reflects HR updates).',
    });
  };

  useEffect(() => {
    setIsDesktop(isTauri());

    if (isTauri()) {
      getVersion().then(setAppVersion);
    }
  }, []);

  const handleInstallPlugin = async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: 'Select your ETS2 or ATS game folder (e.g. steamapps/common/Euro Truck Simulator 2)'
      });

      if (!selected) return;

      setInstallingPlugin(true);
      const gamePath = selected as string;
      const pluginDir = `${gamePath}\\bin\\win_x64\\plugins`;

      // Create plugins folder if needed
      if (!(await exists(pluginDir))) {
        await mkdir(pluginDir, { recursive: true });
      }

      // Resolve the bundled DLL from app resources
      const sourceDll = await resolveResource('resources/myhub_telemetry.dll');
      const destPath = `${pluginDir}\\myhub_telemetry.dll`;

      await copyFile(sourceDll, destPath);

      setPluginInstalled(true);
      toast({
        title: 'Telemetry Plugin Installed!',
        description: `Plugin was copied to ${pluginDir}. Restart your game to activate it.`,
      });
    } catch (err) {
      console.error('Plugin install error:', err);
      toast({
        variant: 'destructive',
        title: 'Installation Failed',
        description: String(err),
      });
    } finally {
      setInstallingPlugin(false);
    }
  };

  const handleFetchTmpAvatar = async () => {
    if (!user || !tmpId.trim()) return;
    setFetchingAvatar('tmp');
    try {
      const fetched = await fetchPlayerAvatar(tmpId.trim(), user.id);
      if (fetched) {
        setTmpAvatarUrl(fetched);
        toast({ title: 'TruckersMP Avatar Synced', description: 'Profile photo updated from TruckersMP.' });
      } else {
        toast({ variant: 'destructive', title: 'Not Found', description: 'Could not fetch avatar for that TruckersMP ID.' });
      }
    } finally {
      setFetchingAvatar(null);
    }
  };

  const handleFetchTlmpAvatar = async () => {
    if (!user || !tlmpId.trim()) return;
    setFetchingAvatar('tlmp');
    try {
      const fetched = await fetchTrucklineAvatar(tlmpId.trim(), user.id);
      if (fetched) {
        setTmpAvatarUrl(fetched);
        toast({ title: 'TrucklineMP Avatar Synced', description: 'Profile photo updated from TrucklineMP.' });
      } else {
        toast({ variant: 'destructive', title: 'Not Found', description: 'Could not fetch avatar for that TrucklineMP handle or ID.' });
      }
    } finally {
      setFetchingAvatar(null);
    }
  };

  const handleUpdateProfile = async () => {
    if (!user) return;

    setLoading(true);

    const trimmedTmp = tmpId.trim();
    const trimmedTlmp = tlmpId.trim();
    const prevTlmp = ((user.user_metadata as any)?.tlmp_id as string) || '';

    // Persist TrucklineMP handle/ID in user metadata & local cache
    if (trimmedTlmp !== prevTlmp) {
      try {
        localStorage.setItem('hub_tlmp_id', trimmedTlmp);
      } catch {
        // Ignore storage errors
      }
      await supabase.auth.updateUser({
        data: { tlmp_id: trimmedTlmp || null },
      });
    }

    // Fetch avatar from changed platform ID/handle
    let avatarUrl = profile?.avatar_url || null;
    if (trimmedTlmp && trimmedTlmp !== prevTlmp) {
      const fetched = await fetchTrucklineAvatar(trimmedTlmp, user.id);
      if (fetched) {
        avatarUrl = fetched;
        setTmpAvatarUrl(fetched);
      }
    } else if (trimmedTmp && trimmedTmp !== profile?.tmp_id) {
      const fetched = await fetchPlayerAvatar(trimmedTmp, user.id);
      if (fetched) {
        avatarUrl = fetched;
        setTmpAvatarUrl(fetched);
      }
    } else if (!trimmedTmp && !trimmedTlmp) {
      avatarUrl = null;
      setTmpAvatarUrl(null);
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        tmp_id: trimmedTmp || null,
        avatar_url: avatarUrl
      })
      .eq('user_id', user.id);

    if (error) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message,
      });
    } else {
      toast({
        title: 'Profile Updated',
        description: 'Your settings and avatar have been saved.',
      });
    }
    setLoading(false);
  };

  const handleNotificationToggle = async (enabled: boolean) => {
    setNotificationsEnabled(enabled);

    if (enabled && 'Notification' in window && Notification.permission === 'default') {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setNotificationsEnabled(false);
        toast({
          variant: 'destructive',
          title: 'Permission Denied',
          description: 'Please enable notifications in your browser settings.',
        });
      }
    }
  };
  // HANDLER: Always on Top (Actually triggers Windows behavior)
  const handleAlwaysOnTopToggle = async (enabled: boolean) => {
    setAlwaysOnTopStore(enabled);
    if (isTauri()) {
      await setAlwaysOnTop(enabled);
      toast({
        title: enabled ? 'Always on Top Enabled' : 'Always on Top Disabled',
        description: enabled ? 'Hub will stay above other windows.' : 'Hub will behave normally.',
      });
    }
  };
  return (
    <>
      <PageTransition>
        <div className="max-w-2xl mx-auto space-y-6">
          {/* Header */}
          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-bold gradient-text">Settings</h1>
            <p className="text-muted-foreground text-sm mt-1">Manage your account and app preferences</p>
          </div>

          {/* Profile Info */}
          <GlassCard className="transition-all duration-200 hover:border-primary/30">
            <h3 className="text-lg font-semibold mb-6 flex items-center gap-2">
              <User size={20} className="text-primary" />
              Profile Information
            </h3>

            <div className="space-y-6">
              {/* Profile Avatar & Details */}
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5">
                <div className="relative group shrink-0">
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-2xl sm:text-3xl overflow-hidden border-2 border-primary/30 shadow-inner">
                    {effectiveAvatar ? (
                      <img
                        src={effectiveAvatar}
                        alt={profile?.username || 'User'}
                        className="w-full h-full object-cover"
                        onError={() => setTmpAvatarUrl(null)}
                      />
                    ) : (
                      profile?.username?.charAt(0).toUpperCase() || 'U'
                    )}
                  </div>
                </div>

                <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
                  <div>
                    <p className="text-lg sm:text-xl font-semibold truncate">{profile?.username}</p>
                    <p className="text-muted-foreground text-sm truncate">{profile?.email}</p>
                  </div>

                  {/* Photo Actions */}
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handlePhotoUpload}
                    />

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs h-8 gap-1.5"
                    >
                      {uploadingPhoto ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Camera size={13} />
                      )}
                      {hasLocalPhoto ? 'Change Photo' : 'Upload Photo'}
                    </Button>

                    {hasLocalPhoto && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleRemovePhoto}
                        className="text-xs h-8 text-destructive hover:bg-destructive/10 hover:text-destructive gap-1.5"
                      >
                        <Trash2 size={13} />
                        Remove Photo
                      </Button>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Upload JPG or PNG (max 5MB). Photo is saved in your local device cache only and not sent to server.
                  </p>
                </div>
              </div>

              {/* Profile Photo Source Option */}
              <div className="space-y-3 pt-3 border-t border-border/40">
                <Label className="text-sm font-medium flex items-center gap-2">
                  <ImageIcon size={15} className="text-primary" />
                  Profile Photo Source
                </Label>

                <RadioGroup
                  value={avatarSource}
                  onValueChange={(val) => handleSourceChange(val as AvatarSource)}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                >
                  <label
                    htmlFor="source-local"
                    className={cn(
                      "flex items-start gap-3 p-3.5 rounded-xl border transition-all cursor-pointer select-none",
                      avatarSource === 'local'
                        ? "border-primary/60 bg-primary/10 shadow-sm shadow-primary/10"
                        : "border-border/60 bg-card/40 hover:bg-secondary/40"
                    )}
                  >
                    <RadioGroupItem value="local" id="source-local" className="mt-0.5" />
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold">Use my uploaded photo</span>
                        <Badge variant="secondary" className="text-[10px] py-0 px-1.5 h-4">Local cache</Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        Shows the photo you uploaded. Changes made by HR in User Management do not affect it.
                      </p>
                      {!hasLocalPhoto && avatarSource === 'local' && (
                        <p className="text-[10px] text-amber-500 font-medium">
                          No local photo uploaded yet. Falling back to TMP photo.
                        </p>
                      )}
                    </div>
                  </label>

                  <label
                    htmlFor="source-tmp"
                    className={cn(
                      "flex items-start gap-3 p-3.5 rounded-xl border transition-all cursor-pointer select-none",
                      avatarSource === 'tmp'
                        ? "border-primary/60 bg-primary/10 shadow-sm shadow-primary/10"
                        : "border-border/60 bg-card/40 hover:bg-secondary/40"
                    )}
                  >
                    <RadioGroupItem value="tmp" id="source-tmp" className="mt-0.5" />
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold">Use network photo</span>
                        <Badge variant="secondary" className="text-[10px] py-0 px-1.5 h-4">TMP / TLMP</Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        Shows the synced avatar from TruckersMP or TrucklineMP, reflecting HR updates.
                      </p>
                    </div>
                  </label>
                </RadioGroup>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email" className="flex items-center gap-2 text-sm">
                  <Mail size={14} />
                  Email Address
                </Label>
                <Input
                  id="email"
                  value={profile?.email || ''}
                  disabled
                  className="glass-input opacity-60"
                />
                <p className="text-xs text-muted-foreground">Email cannot be changed</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="tmpId" className="flex items-center gap-2 text-sm">
                    <Truck size={14} />
                    TruckersMP ID
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="tmpId"
                      placeholder="Your TMP ID"
                      value={tmpId}
                      onChange={(e) => setTmpId(e.target.value)}
                      className="glass-input"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!tmpId.trim() || fetchingAvatar !== null}
                      onClick={handleFetchTmpAvatar}
                      className="shrink-0"
                    >
                      {fetchingAvatar === 'tmp' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Fetch'}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Used to fetch your TruckersMP profile avatar
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="tlmpId" className="flex items-center gap-2 text-sm">
                    <Truck size={14} />
                    TrucklineMP Handle / ID
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="tlmpId"
                      placeholder="Handle or User ID"
                      value={tlmpId}
                      onChange={(e) => setTlmpId(e.target.value)}
                      className="glass-input"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!tlmpId.trim() || fetchingAvatar !== null}
                      onClick={handleFetchTlmpAvatar}
                      className="shrink-0"
                    >
                      {fetchingAvatar === 'tlmp' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Fetch'}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Fetches avatar from api.trucklinemp.com/users/{'{handleOrId}'}
                  </p>
                </div>
              </div>

              <Button
                onClick={handleUpdateProfile}
                disabled={loading}
                className="rounded-full neon-glow w-full sm:w-auto"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                Save Changes
              </Button>
            </div>
          </GlassCard>

          {/* Notifications */}
          <GlassCard className="transition-all duration-200 hover:border-primary/30">
            <h3 className="text-lg font-semibold mb-6 flex items-center gap-2">
              <Bell size={20} className="text-primary" />
              Notifications
            </h3>

            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 rounded-xl bg-muted/30">
                <div className="flex-1 min-w-0 mr-4">
                  <p className="font-medium text-sm">Event Reminders</p>
                  <p className="text-xs text-muted-foreground">Get notified before events start</p>
                </div>
                <Switch
                  checked={notificationsEnabled}
                  onCheckedChange={handleNotificationToggle}
                />
              </div>

              <p className="text-xs text-muted-foreground px-1">
                Reminders at 30, 15, 5, and 1 minute before event start
              </p>
            </div>
          </GlassCard>

          {/* Desktop App Settings (Tauri) */}
          {isDesktop && (
            <GlassCard className="transition-all duration-200 hover:border-primary/30">
              <h3 className="text-lg font-semibold mb-6 flex items-center gap-2">
                <Monitor size={20} className="text-primary" />
                Desktop App (Overlay)
              </h3>

              <div className="space-y-4">
                {/* Row 1: Always on Top */}
                <div className="flex items-center justify-between p-4 rounded-xl bg-muted/30">
                  <div className="flex-1 min-w-0 mr-4">
                    <p className="font-medium text-sm">Always on Top</p>
                    <p className="text-xs text-muted-foreground">Keep hub above other windows</p>
                  </div>
                  <Switch
                    checked={alwaysOnTop}
                    onCheckedChange={handleAlwaysOnTopToggle}
                  />
                </div>
              </div>
            </GlassCard>
          )}

          {/* Telemetry Plugin Setup */}
          {isDesktop && (
            <GlassCard className="transition-all duration-200 hover:border-primary/30 border-amber-500/30 bg-amber-500/5">
              <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Download size={20} className="text-amber-500" />
                Telemetry Plugin Setup
              </h3>

              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  The telemetry plugin is required for live truck data (speed, fuel, cargo, etc.).
                  Select your <strong>ETS2 or ATS game folder</strong> and the plugin will be automatically installed.
                </p>

                <div className="p-4 rounded-xl bg-muted/30">
                  <p className="text-xs text-muted-foreground mb-3">
                    Typical path: <code>C:\Program Files (x86)\Steam\steamapps\common\Euro Truck Simulator 2</code>
                  </p>

                  {pluginInstalled ? (
                    <div className="flex items-center gap-2 text-green-400">
                      <CheckCircle size={18} />
                      <span className="text-sm font-medium">Plugin installed successfully! Restart your game.</span>
                    </div>
                  ) : (
                    <Button
                      onClick={handleInstallPlugin}
                      disabled={installingPlugin}
                      className="gap-2 rounded-full neon-glow"
                    >
                      {installingPlugin ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FolderOpen size={16} />
                      )}
                      {installingPlugin ? 'Installing...' : 'Select Game Folder & Install'}
                    </Button>
                  )}
                </div>
              </div>
            </GlassCard>
          )}

          {/* Software Updates */}
          {isDesktop && (
            <GlassCard className="transition-all duration-200 hover:border-primary/30 bg-primary/5">
              <h3 className="text-lg font-semibold mb-6 flex items-center gap-2">
                <RefreshCw size={20} className="text-primary" />
                Software Updates
              </h3>

              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 rounded-xl bg-muted/30">
                  <div className="flex-1 min-w-0 mr-4">
                    <p className="font-medium text-sm">App Version: <span className="text-primary font-mono">{appVersion || '...'}</span></p>
                    <p className="text-xs text-muted-foreground">Stay up to date with the latest features</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => checkForUpdates(true)}
                    disabled={isChecking}
                    className="rounded-full border-primary/30 hover:bg-primary/20"
                  >
                    {isChecking ? (
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    ) : (
                      <RefreshCw size={14} className="mr-2" />
                    )}
                    Check for Updates
                  </Button>
                </div>
              </div>
            </GlassCard>
          )}

          {/* Display Settings */}
          <GlassCard className="transition-all duration-200 hover:border-primary/30">
            <h3 className="text-lg font-semibold mb-6 flex items-center gap-2">
              <Sun size={20} className="text-primary" />
              Display Settings
            </h3>

            <div className="space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-2 text-sm">
                    <Moon size={14} className="text-muted-foreground" />
                    Brightness
                    <Sun size={14} className="text-muted-foreground" />
                  </Label>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground w-12 text-right">
                      {Math.round(brightness * 100)}%
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={resetBrightness}
                      className="h-8 w-8 p-0"
                      title="Reset to default"
                    >
                      <RotateCcw size={14} />
                    </Button>
                  </div>
                </div>
                <Slider
                  value={[brightness]}
                  onValueChange={([value]) => setBrightness(value)}
                  min={MIN_BRIGHTNESS}
                  max={MAX_BRIGHTNESS}
                  step={0.05}
                  className="w-full"
                />
                <p className="text-xs text-muted-foreground">
                  Adjust the overall brightness of the interface
                </p>
              </div>
            </div>
          </GlassCard>

          {/* Account Status */}
          <GlassCard className="transition-all duration-200 hover:border-primary/30">
            <h3 className="text-lg font-semibold mb-6 flex items-center gap-2">
              <Shield size={20} className="text-primary" />
              Account Status
            </h3>

            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 p-4 rounded-xl bg-muted/30">
                <div>
                  <p className="font-medium text-sm">Approval Status</p>
                  <p className="text-xs text-muted-foreground">Your account verification status</p>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-medium w-fit ${profile?.approval_status === 'approved'
                  ? 'bg-primary/20 text-primary'
                  : profile?.approval_status === 'pending'
                    ? 'bg-amber-500/20 text-amber-500'
                    : 'bg-destructive/20 text-destructive'
                  }`}>
                  {profile?.approval_status || 'pending'}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 p-4 rounded-xl bg-muted/30">
                <div>
                  <p className="font-medium text-sm">Role</p>
                  <p className="text-xs text-muted-foreground">Your assigned role in the VTC</p>
                </div>
                <span className="px-3 py-1 rounded-full bg-primary/20 text-primary text-xs font-medium w-fit">
                  {roles[0]?.replace('_', ' ').toUpperCase() || 'DRIVER'}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 p-4 rounded-xl bg-muted/30">
                <div>
                  <p className="font-medium text-sm">Member Since</p>
                  <p className="text-xs text-muted-foreground">Account creation date</p>
                </div>
                <span className="text-muted-foreground text-xs">
                  {profile?.created_at
                    ? new Date(profile.created_at).toLocaleDateString('en-US', {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric'
                    })
                    : '—'}
                </span>
              </div>
            </div>
          </GlassCard>

          {/* Performance Info */}
          <GlassCard className="transition-all duration-200 hover:border-primary/30">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Cpu size={20} className="text-primary" />
              Performance
            </h3>

            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-muted/30">
                <div>
                  <Label htmlFor="chart-animations" className="text-sm font-medium cursor-pointer">
                    Chart Animations
                  </Label>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Enable smooth transitions on Dashboard, Fleet Overview, and My Stats charts (off by default for smoother performance)
                  </p>
                </div>
                <Switch
                  id="chart-animations"
                  checked={chartAnimations}
                  onCheckedChange={setChartAnimations}
                />
              </div>

              <div className="p-4 rounded-xl bg-muted/30">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  This app is optimized for low resource usage with ~40MB RAM footprint.
                  Uses CSS transforms for GPU-accelerated animations and virtual lists
                  to prevent memory bloat. Safe to run alongside ETS2/ATS.
                </p>
              </div>
            </div>
          </GlassCard>

          {/* Security */}
          <GlassCard className="transition-all duration-200 hover:border-primary/30">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Key size={20} className="text-primary" />
              Security
            </h3>

            <div className="p-4 rounded-xl bg-muted/30">
              <p className="text-xs text-muted-foreground leading-relaxed">
                Password changes and account security settings can be managed through the HR team.
                Contact an administrator if you need to update your credentials.
              </p>
            </div>
          </GlassCard>
        </div>
      </PageTransition>
    </>
  );
}