import React, { useState, useEffect } from 'react';
import { useOverlayConfig } from '@/hooks/useOverlayConfig';
import { OverlayCanvas } from '@/components/overlay/OverlayCanvas';
import { WidgetType } from '@/types/overlay';
import { TelemetryData } from '@/hooks/useTelemetry';
import { useGlobalTelemetry } from '@/contexts/TelemetryContext';
import {
  isOverlayActive,
  setOverlayActive,
  isOverlayEditMode,
  setOverlayEditMode,
  getOverlayToggleHotkey,
  setOverlayToggleHotkey,
  setOverlayHotkeyRecording,
  DEFAULT_OVERLAY_TOGGLE_HOTKEY,
} from '@/lib/overlayManager';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Layers,
  RotateCcw,
  Sliders,
  Gauge,
  Compass,
  Fuel,
  Wrench,
  Bell,
  Navigation,
  FileJson,
  Upload,
  CheckCircle2,
  Tv,
  Move,
  Clock,
  Eye,
  EyeOff,
  Settings as SettingsIcon,
  AlertTriangle,
  Keyboard,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { UiverseSwitch } from '@/components/ui/UiverseSwitch';
import { LiquidRadio } from '@/components/ui/LiquidRadio';

// Mock telemetry for live studio preview
export const mockTelemetryData: TelemetryData = {
  game: {
    connected: true,
    paused: false,
    time: 14 * 60 + 35,
    scale: 1.0,
    nextRestStop: 180,
    pluginVersion: '1.2.0',
    mpTimeOffset: 0,
  },
  truck: {
    brand: 'Scania',
    name: 'S 730 V8 Highline',
    licensePlate: 'TRUCK-730',
    pos: { x: 0, y: 0, z: 0, heading: 1.25, pitch: 0, roll: 0 },
    dash: {
      speed: 84.6,
      rpm: 1320,
      gear: 11,
      displayedGear: 11,
      odometer: 148200,
      fuel: 680,
      fuelCapacity: 950,
      fuelRange: 1650,
      fuelWarning: false,
      adblue: 75,
      adblueWarning: false,
      waterTemp: 88,
      oilTemp: 92,
      batteryVoltage: 24.2,
      airPressure: 115,
      avgFuelConsumption: 31.8,
    },
    lights: {
      lowBeam: true,
      highBeam: false,
      parking: true,
      beacon: true,
      hazard: false,
      lblinker: false,
      rblinker: false,
      auxFront: 1,
      auxRoof: 1,
    },
    inputs: {
      steering: 0.05,
      throttle: 0.45,
      brake: 0,
      clutch: 0,
      effectiveSteering: 0.05,
      cruiseControl: true,
    },
    damage: {
      engine: 0.02,
      transmission: 0.01,
      cabin: 0,
      chassis: 0.01,
      wheels: 0.03,
      total: 0.02,
    },
    navigation: {
      distance: 124500, // 124.5 km
      time: 5400, // 1.5 hr
      speedLimit: 80,
    },
    geometry: {
      cabinPos: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 },
      headPos: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 },
      hookPos: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 },
      wheelCount: 6,
    },
  },
  trailer: [
    {
      attached: true,
      id: 'curtainsider',
      brand: 'Krone',
      bodyType: 'Curtain',
      chainType: 'single',
      licensePlate: 'KR-901',
      damage: 0.01,
    },
  ],
  job: {
    active: true,
    cargo: 'Industrial Machinery',
    cargoId: 'machinery',
    source: 'Rotterdam',
    destination: 'Berlin',
    distanceKm: 692,
    plannedDistance: 692,
    income: 28450,
    progress: 0.82,
    cargoMass: 24500, // 24.5 tonnes
    cargoDamageLive: 0,
    cargoDamage: 0,
    cargoEvent: 0,
    cargoAccessoryId: '',
    market: 'freight_market',
    isSpecial: false,
    revenue: 28450,
    xp: 1350,
    autoPark: false,
    autoLoad: false,
  },
  events: {
    delivered: 0,
    cancelled: 0,
    fined: 0,
    fineAmount: 0,
    toll: 1,
    tollAmount: 45,
    jobEvent: 0,
    ferryAmount: 0,
    trainAmount: 0,
    fuelAmount: 0,
    repairAmount: 0,
  },
  timestamp: Date.now(),
};

// Simple clean option button without glows
const SimpleOptionButton: React.FC<{
  active: boolean;
  label: string;
  onClick: () => void;
}> = ({ active, label, onClick }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors ${
        active
          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
          : 'bg-slate-800/80 text-slate-400 border-slate-700 hover:text-slate-200 hover:bg-slate-800'
      }`}
    >
      {label}
    </button>
  );
};

interface WidgetMeta {
  label: string;
  icon: any;
  desc: string;
  options: { key: string; label: string }[];
}

const WIDGET_METAS: Record<WidgetType, WidgetMeta> = {
  session: {
    label: 'Clock Bar',
    icon: Clock,
    desc: 'Digital clock (HH:mm) and active MP launcher (TruckersMP / TrucklineMP)',
    options: [
      { key: 'showClock', label: 'Clock (HH:mm)' },
      { key: 'showLauncher', label: 'MP Launcher' },
    ],
  },
  telemetry: {
    label: 'Speed & Gear Bar',
    icon: Gauge,
    desc: 'Speedometer, speed limit, gear, RPM, cruise & compass',
    options: [
      { key: 'showSpeed', label: 'Speed' },
      { key: 'showLimit', label: 'Speed Limit' },
      { key: 'showGear', label: 'Gear (D/R/N)' },
      { key: 'showRpm', label: 'RPM Bar' },
      { key: 'showCruise', label: 'Cruise Control' },
      { key: 'showCompass', label: 'Compass' },
    ],
  },
  indicators: {
    label: 'Vehicle Indicators Bar',
    icon: Compass,
    desc: 'Blinkers, parking brake, headlights & beacon',
    options: [
      { key: 'showSignals', label: 'Turn Blinkers' },
      { key: 'showBrakes', label: 'Parking Brake (P)' },
      { key: 'showLights', label: 'Headlights' },
      { key: 'showBeacon', label: 'Beacon' },
    ],
  },
  job: {
    label: 'Active Delivery Bar',
    icon: CheckCircle2,
    desc: 'Cargo name, tonnes, destination, remaining distance & ETA',
    options: [
      { key: 'showCargo', label: 'Cargo & Weight' },
      { key: 'showDestination', label: 'Destination City' },
      { key: 'showDistance', label: 'Remaining Distance' },
      { key: 'showEta', label: 'ETA Duration' },
    ],
  },
  fuel: {
    label: 'Fuel & AdBlue Bar',
    icon: Fuel,
    desc: 'Fuel tank %, range in km/mi, and AdBlue level',
    options: [
      { key: 'showFuel', label: 'Fuel Tank %' },
      { key: 'showRange', label: 'Remaining Range' },
      { key: 'showAdBlue', label: 'AdBlue Level' },
    ],
  },
  condition: {
    label: 'Wear & Damage Bar',
    icon: Wrench,
    desc: 'Vehicle wear % and cargo damage',
    options: [
      { key: 'showTruckDamage', label: 'Vehicle Wear %' },
      { key: 'showCargoDamage', label: 'Cargo Damage %' },
    ],
  },
  navigation: {
    label: 'Road Alerts Bar',
    icon: Navigation,
    desc: 'Speed limit alerts, destination proximity & fatigue rest alerts',
    options: [
      { key: 'showSpeedAlert', label: 'Speed Limit Alert' },
      { key: 'showArrival', label: 'Arrival Proximity' },
      { key: 'showRestAlert', label: 'Rest Stop Alert' },
    ],
  },
  notifications: {
    label: 'Road Feed Bar',
    icon: Bell,
    desc: 'Live toll fees, traffic fines, fuel refills & delivery completions',
    options: [
      { key: 'showTolls', label: 'Toll Fees' },
      { key: 'showFines', label: 'Traffic Fines' },
      { key: 'showRefuels', label: 'Fuel Refills' },
      { key: 'showJobs', label: 'Deliveries' },
    ],
  },
};

export const Overlay: React.FC = () => {
  const { config, setConfig, updateStyle, toggleWidget, setWidgetPosition, setWidgetOption, resetConfig } =
    useOverlayConfig();
  const globalTelemetry = useGlobalTelemetry();
  const [hudActive, setHudActive] = useState(() => isOverlayActive());
  const [editMode, setEditMode] = useState(() => isOverlayEditMode());
  const [toggleHotkey, setToggleHotkey] = useState(() => getOverlayToggleHotkey());
  const [recordingHotkey, setRecordingHotkey] = useState(false);

  // Listen for external sync (e.g. Esc / global hotkey pressed in Rust or toggled in Settings)
  useEffect(() => {
    const handleActiveChange = (e: any) => {
      setHudActive(Boolean(e.detail?.enabled ?? isOverlayActive()));
    };
    const handleEditChange = (e: any) => {
      setEditMode(Boolean(e.detail?.editMode ?? isOverlayEditMode()));
    };
    const handleHotkeyChange = (e: any) => {
      setToggleHotkey(typeof e.detail?.hotkey === 'string' ? e.detail.hotkey : getOverlayToggleHotkey());
    };
    window.addEventListener('overlay-active-change', handleActiveChange);
    window.addEventListener('overlay-edit-mode-change', handleEditChange);
    window.addEventListener('overlay-toggle-hotkey-change', handleHotkeyChange);
    return () => {
      window.removeEventListener('overlay-active-change', handleActiveChange);
      window.removeEventListener('overlay-edit-mode-change', handleEditChange);
      window.removeEventListener('overlay-toggle-hotkey-change', handleHotkeyChange);
    };
  }, []);

  // Capture key combination when user clicks "Change Hotkey"
  useEffect(() => {
    if (!recordingHotkey) {
      setOverlayHotkeyRecording(false);
      return;
    }

    setOverlayHotkeyRecording(true);

    const resolveMainKey = (e: KeyboardEvent): string | null => {
      const code = e.code;
      if (/^Key[A-Z]$/.test(code)) return code.slice(3);
      if (/^Digit[0-9]$/.test(code)) return code.slice(5);
      if (/^F([1-9]|1[0-2])$/.test(code)) return code;
      if (/^Numpad[0-9]$/.test(code)) return code;
      const specialMap: Record<string, string> = {
        Insert: 'Insert',
        Delete: 'Delete',
        Home: 'Home',
        End: 'End',
        PageUp: 'PageUp',
        PageDown: 'PageDown',
        Space: 'Space',
        Tab: 'Tab',
        Backquote: 'Backquote',
        Minus: 'Minus',
        Equal: 'Equal',
        BracketLeft: 'BracketLeft',
        BracketRight: 'BracketRight',
        Backslash: 'Backslash',
        Semicolon: 'Semicolon',
        Quote: 'Quote',
        Comma: 'Comma',
        Period: 'Period',
        Slash: 'Slash',
      };
      return specialMap[code] ?? null;
    };

    const handleKeyDown = async (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setRecordingHotkey(false);
        return;
      }

      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) {
        return;
      }

      const mainKey = resolveMainKey(e);
      if (!mainKey) {
        toast.error('Unsupported key. Try a letter, number, or F1–F12.');
        return;
      }

      const hasModifier = e.ctrlKey || e.shiftKey || e.altKey;
      const isFunctionOrNav = /^(F([1-9]|1[0-2])|Insert|Delete|Home|End|PageUp|PageDown)$/.test(mainKey);
      if (!hasModifier && !isFunctionOrNav) {
        toast.error('Include Ctrl, Shift, or Alt (or press a Function key like F9).');
        return;
      }

      const parts: string[] = [];
      if (e.ctrlKey) parts.push('Ctrl');
      if (e.shiftKey) parts.push('Shift');
      if (e.altKey) parts.push('Alt');
      parts.push(mainKey);
      const combo = parts.join('+');

      if (combo === 'Ctrl+Shift+O') {
        toast.error('Ctrl+Shift+O is reserved for exiting HUD Edit Mode.');
        return;
      }

      try {
        await setOverlayToggleHotkey(combo);
        setToggleHotkey(combo);
        setRecordingHotkey(false);
        toast.success(`Overlay Show/Hide hotkey set to ${combo}`);
      } catch (err: any) {
        toast.error(typeof err === 'string' ? err : err?.message || 'Failed to save hotkey');
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      setOverlayHotkeyRecording(false);
    };
  }, [recordingHotkey]);

  const handleToggleHud = async (val: boolean) => {
    setHudActive(val);
    if (!val) {
      setEditMode(false);
      await setOverlayEditMode(false);
    }
    await setOverlayActive(val);
    toast.success(val ? 'In-Game HUD Overlay Enabled' : 'In-Game HUD Overlay Disabled');
  };

  const handleToggleEditMode = async () => {
    const nextVal = !editMode;
    if (nextVal && !hudActive) {
      setHudActive(true);
      await setOverlayActive(true);
    }
    setEditMode(nextVal);
    await setOverlayEditMode(nextVal);
    toast.success(
      nextVal
        ? 'Full-Screen Edit Mode: Drag bars to position them on screen (Press Esc to Save & Exit)'
        : 'Edit Mode Exited: HUD in Click-Through Driving Mode'
    );
  };

  useEffect(() => {
    return () => {
      // Auto-exit edit mode when navigating away from HUD Overlay page
      setOverlayEditMode(false);
    };
  }, []);

  // Export JSON
  const handleExportJson = () => {
    const jsonStr = JSON.stringify(config, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'my-hub-overlay-config.json';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Overlay layout exported');
  };

  // Import JSON
  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.widgets && Array.isArray(parsed.widgets)) {
          setConfig(parsed);
          toast.success('Overlay layout imported');
        } else {
          toast.error('Invalid configuration format');
        }
      } catch (err) {
        toast.error('Failed to parse JSON file');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header Banner - Clean background, no artificial glows */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl bg-aura-card border border-aura-border">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-wide">
            In-Game HUD Overlay
          </h1>
          <p className="text-sm text-gray-400 mt-0.5">
            Compact, single-line telemetry bars. Drag any bar anywhere on your screen and customize its options below.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Master In-Game Overlay Toggle */}
          <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-black/40 border border-white/10">
            <span className="text-xs font-medium text-gray-300">Overlay Active</span>
            <UiverseSwitch checked={hudActive} onChange={handleToggleHud} size="sm" />
          </div>

          {/* Set Overlay (Full-Screen Edit Mode) Button */}
          <button
            type="button"
            onClick={handleToggleEditMode}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all shadow-sm ${
              editMode
                ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 active:bg-cyan-300'
                : 'border border-cyan-500/40 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25 hover:border-cyan-400 active:bg-cyan-500/35'
            }`}
          >
            <Move size={14} className="mr-1.5 shrink-0" />
            <span>{editMode ? 'Exit Edit Mode (Esc)' : 'Set Overlay (Full-Screen Edit Mode)'}</span>
          </button>

          <Link
            to="/settings"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/15 text-xs font-medium text-gray-200 hover:bg-white/15 hover:text-white hover:border-white/30 active:bg-white/25 transition-colors"
          >
            <SettingsIcon size={14} className="text-cyan-400" />
            <span>Settings</span>
          </Link>

          <button
            type="button"
            onClick={resetConfig}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white/[0.06] border border-white/15 text-gray-200 hover:bg-white/15 hover:text-white hover:border-white/30 active:bg-white/25 transition-colors"
          >
            <RotateCcw size={14} className="mr-1.5" />
            Reset Layout
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white/[0.06] border border-white/15 text-gray-200 hover:bg-white/15 hover:text-white hover:border-white/30 active:bg-white/25 transition-colors"
          >
            <FileJson size={14} className="mr-1.5" />
            Export
          </button>

          <label className="cursor-pointer">
            <input type="file" accept=".json" className="hidden" onChange={handleImportJson} />
            <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white/[0.06] border border-white/15 text-gray-200 hover:bg-white/15 hover:text-white hover:border-white/30 active:bg-white/25 transition-colors">
              <Upload size={14} className="mr-1.5" />
              Import
            </div>
          </label>
        </div>
      </div>

      {/* Game Graphics Mode Requirement Notice */}
      <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs leading-relaxed">
        <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <span className="font-semibold text-amber-300">Important: Set Game Graphics to Borderless / Windowed</span>
          <p className="text-gray-300">
            For the overlay to render on top of Euro Truck Simulator 2 or American Truck Simulator, your game graphics mode must be set to{' '}
            <strong className="text-white">Borderless</strong> or <strong className="text-white">Windowed</strong> in the game's Options &gt; Graphics menu.
            In true Exclusive Fullscreen, Windows DirectX takes exclusive control of the display and prevents transparent desktop windows from displaying over the game.
          </p>
        </div>
      </div>



      {/* Master Configuration Controls */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Scale Slider */}
        <div className="p-5 rounded-2xl bg-aura-card border border-aura-border space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-white">HUD Scale</span>
            <span className="text-xs font-mono font-bold text-cyan-400">
              {Math.round((config.style?.scale ?? 1.0) * 100)}%
            </span>
          </div>
          <Slider
            min={0.6}
            max={1.5}
            step={0.05}
            value={[config.style?.scale ?? 1.0]}
            onValueChange={([val]) => updateStyle({ scale: Number(val.toFixed(2)) })}
            className="cursor-pointer"
          />
          <p className="text-[11px] text-gray-400">
            Resizes all single-line bars proportionately for your resolution.
          </p>
        </div>

        {/* Background Opacity */}
        <div className="p-5 rounded-2xl bg-aura-card border border-aura-border space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-white">Glass Bar Opacity</span>
            <span className="text-xs font-mono font-bold text-cyan-400">
              {Math.round((config.style?.backgroundOpacity ?? 1.0) * 100)}%
            </span>
          </div>
          <Slider
            min={0.2}
            max={1.0}
            step={0.05}
            value={[config.style?.backgroundOpacity ?? 1.0]}
            onValueChange={([val]) => updateStyle({ backgroundOpacity: Number(val.toFixed(2)) })}
            className="cursor-pointer"
          />
          <p className="text-[11px] text-gray-400">
            Adjusts background bar tinting against in-game daylight and nighttime asphalt.
          </p>
        </div>

        {/* Speed & Distance Units - High contrast liquid slider */}
        <div className="p-5 rounded-2xl bg-aura-card border border-aura-border space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-white">Measurement Units</span>
            <span className="text-xs font-mono font-bold text-cyan-400 uppercase">
              {config.style?.units ?? 'metric'}
            </span>
          </div>
          <LiquidRadio
            value={config.style?.units ?? 'metric'}
            onChange={(units) => updateStyle({ units })}
          />
          <p className="text-[11px] text-gray-400">
            Toggles between km/h (European ETS2) and mph (American ATS).
          </p>
        </div>
      </div>

      {/* Global Quick Show/Hide Hotkey */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-aura-card border border-aura-border">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
            <Keyboard size={17} />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">Quick Show / Hide Hotkey</h3>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Global shortcut to toggle the HUD overlay on or off mid-drive without alt-tabbing. Edit Mode exit remains{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono text-gray-200">Esc</kbd> or{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono text-gray-200">Ctrl+Shift+O</kbd>.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="px-3 py-1.5 rounded-xl bg-black/50 border border-white/15 font-mono text-xs font-bold text-cyan-300 min-w-[110px] text-center">
            {recordingHotkey ? 'Press keys...' : toggleHotkey || 'Disabled'}
          </div>

          <button
            type="button"
            onClick={() => setRecordingHotkey((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              recordingHotkey
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 hover:bg-amber-500/30'
                : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40 hover:bg-cyan-500/25'
            }`}
          >
            {recordingHotkey ? 'Cancel (Esc)' : 'Change Hotkey'}
          </button>

          {toggleHotkey !== DEFAULT_OVERLAY_TOGGLE_HOTKEY && (
            <button
              type="button"
              onClick={async () => {
                await setOverlayToggleHotkey(DEFAULT_OVERLAY_TOGGLE_HOTKEY);
                setToggleHotkey(DEFAULT_OVERLAY_TOGGLE_HOTKEY);
                setRecordingHotkey(false);
                toast.success(`Hotkey reset to ${DEFAULT_OVERLAY_TOGGLE_HOTKEY}`);
              }}
              className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-white/[0.06] border border-white/15 text-gray-200 hover:bg-white/15"
            >
              Reset
            </button>
          )}

          {toggleHotkey && (
            <button
              type="button"
              onClick={async () => {
                await setOverlayToggleHotkey('');
                setToggleHotkey('');
                setRecordingHotkey(false);
                toast.info('Quick Show/Hide hotkey disabled');
              }}
              className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-white/[0.06] border border-white/15 text-gray-400 hover:text-rose-300 hover:border-rose-500/30"
            >
              Disable
            </button>
          )}
        </div>
      </div>

      {/* Widget Options & Configuration Manager */}
      <div className="space-y-4">
        {(() => {
          const activeWidgets = config.widgets.filter(
            (w) =>
              (w.type as string) !== 'media' &&
              (w.type as string) !== 'brand' &&
              Boolean(WIDGET_METAS[w.type])
          );

          return (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Sliders size={18} className="text-cyan-400" />
                  HUD Bars & Information Toggles ({activeWidgets.length})
                </h2>
                <span className="text-xs text-gray-400">
                  Toggle entire bars on/off, and customize exactly which items to show inside each bar.
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeWidgets.map((w) => {
                  const meta = WIDGET_METAS[w.type];
                  const Icon = meta.icon;
                  const isEnabled = w.enabled !== false;

            return (
              <div
                key={w.id}
                className={`p-4 rounded-2xl border transition-all ${
                  isEnabled
                    ? 'bg-aura-card border-aura-border'
                    : 'bg-aura-card/40 border-white/5 opacity-60'
                }`}
              >
                {/* Header with Icon, Title and Simple Switch */}
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                        isEnabled
                          ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
                          : 'bg-white/5 border-white/10 text-gray-400'
                      }`}
                    >
                      <Icon size={16} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">{meta.label}</h3>
                      <p className="text-[11px] text-gray-400">{meta.desc}</p>
                    </div>
                  </div>

                  <UiverseSwitch
                    checked={isEnabled}
                    onChange={(checked) => toggleWidget(w.id, checked)}
                    size="sm"
                  />
                </div>

                {/* Sub-options for this bar */}
                {isEnabled && meta.options.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-white/5">
                    <div className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">
                      Visible Items in this Bar:
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {meta.options.map((opt) => {
                        const optActive = (w.options?.[opt.key] as boolean) !== false;
                        return (
                          <SimpleOptionButton
                            key={opt.key}
                            label={opt.label}
                            active={optActive}
                            onClick={() => setWidgetOption(w.id, opt.key, !optActive)}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </>
    );
  })()}
</div>

      {/* Overlay Shortcut Keys Reference */}
      <div className="p-5 rounded-2xl bg-aura-card border border-aura-border space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Keyboard size={18} className="text-cyan-400" />
            HUD Shortcut Keys
          </h2>
          <span className="text-xs text-gray-400">
            Quick keyboard controls for managing the overlay while driving or editing
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="flex flex-col justify-between gap-2 p-3.5 rounded-xl bg-black/30 border border-white/10">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">Show / Hide Overlay</span>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                Global
              </span>
            </div>
            <p className="text-[11px] text-gray-400 leading-relaxed">
              Toggles the HUD overlay on or off mid-drive without alt-tabbing out of the game. Customizable above.
            </p>
            <div className="pt-1">
              <kbd className="inline-block px-2 py-1 rounded-md bg-white/10 border border-white/15 font-mono text-[11px] font-bold text-cyan-300">
                {toggleHotkey || 'Disabled'}
              </kbd>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-2 p-3.5 rounded-xl bg-black/30 border border-white/10">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">Save &amp; Exit Edit Mode</span>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Edit Mode
              </span>
            </div>
            <p className="text-[11px] text-gray-400 leading-relaxed">
              Saves HUD bar and editor toolbar positions, exits Full-Screen Edit Mode, and restores click-through driving mode. Also cancels hotkey recording.
            </p>
            <div className="pt-1">
              <kbd className="inline-block px-2 py-1 rounded-md bg-white/10 border border-white/15 font-mono text-[11px] font-bold text-white">
                Esc
              </kbd>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-2 p-3.5 rounded-xl bg-black/30 border border-white/10">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">Emergency Exit Edit Mode</span>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                Global
              </span>
            </div>
            <p className="text-[11px] text-gray-400 leading-relaxed">
              Exits Full-Screen Edit Mode from anywhere (even if the overlay window loses focus) and returns to click-through mode.
            </p>
            <div className="pt-1">
              <kbd className="inline-block px-2 py-1 rounded-md bg-white/10 border border-white/15 font-mono text-[11px] font-bold text-white">
                Ctrl+Shift+O
              </kbd>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
