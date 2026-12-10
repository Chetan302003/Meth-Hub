export type WidgetType =
  | 'session'
  | 'telemetry'
  | 'job'
  | 'fuel'
  | 'condition'
  | 'indicators'
  | 'notifications'
  | 'navigation';

export type WidgetAnchor =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right';

export interface WidgetPosition {
  x: number; // percentage (0 - 100)
  y: number; // percentage (0 - 100)
}

export interface WidgetOffset {
  x: number;
  y: number;
}

export interface WidgetConfig {
  id: string;
  type: WidgetType;
  anchor?: WidgetAnchor;
  position?: WidgetPosition;
  offset?: WidgetOffset;
  options: Record<string, boolean | string | number>;
  style?: Record<string, any>;
  enabled?: boolean;
}

export interface OverlayStyle {
  animations: 'system' | 'reduced' | 'none';
  backgroundOpacity: number;
  blur: boolean;
  scale: number;
  units: 'metric' | 'imperial';
  accentColor?: string;
}

export interface OverlayConfig {
  density: string;
  frame: string;
  kind: string;
  profiles: any[];
  skin: string;
  style: OverlayStyle;
  tokens: Record<string, any>;
  version: number;
  widgets: WidgetConfig[];
}

export const DEFAULT_OVERLAY_CONFIG: OverlayConfig = {
  density: 'full',
  frame: 'screen',
  kind: 'waylog-overlay',
  profiles: [],
  skin: 'waylog',
  style: {
    animations: 'system',
    backgroundOpacity: 1,
    blur: false,
    scale: 1,
    units: 'metric',
  },
  tokens: {},
  version: 7,
  widgets: [
    {
      id: 'session-widget',
      type: 'session',
      anchor: 'top-left',
      position: { x: 2, y: 2 },
      options: {
        showClock: true,
        showLauncher: true,
      },
      enabled: true,
    },
    {
      id: 'telemetry-widget',
      type: 'telemetry',
      anchor: 'bottom-left',
      position: { x: 2, y: 94 },
      options: {
        showSpeed: true,
        showLimit: true,
        showGear: true,
        showRpm: true,
        showCruise: true,
        showCompass: true,
      },
      enabled: true,
    },
    {
      id: 'indicators-widget',
      type: 'indicators',
      anchor: 'bottom-left',
      position: { x: 30, y: 94 },
      options: {
        showSignals: true,
        showBrakes: true,
        showLights: true,
        showBeacon: true,
      },
      enabled: true,
    },
    {
      id: 'job-widget',
      type: 'job',
      anchor: 'top-right',
      position: { x: 68, y: 2 },
      options: {
        showCargo: true,
        showDestination: true,
        showDistance: true,
        showEta: true,
      },
      enabled: true,
    },
    {
      id: 'fuel-widget',
      type: 'fuel',
      anchor: 'bottom-right',
      position: { x: 68, y: 94 },
      options: {
        showFuel: true,
        showRange: true,
        showAdBlue: true,
      },
      enabled: true,
    },
    {
      id: 'condition-widget',
      type: 'condition',
      anchor: 'bottom-right',
      position: { x: 86, y: 94 },
      options: {
        showTruckDamage: true,
        showCargoDamage: true,
      },
      enabled: true,
    },
    {
      id: 'navigation-widget',
      type: 'navigation',
      anchor: 'top-center',
      position: { x: 42, y: 2 },
      options: {
        showSpeedAlert: true,
        showArrival: true,
        showRestAlert: true,
      },
      enabled: true,
    },
    {
      id: 'notifications-widget',
      type: 'notifications',
      anchor: 'top-center',
      position: { x: 42, y: 6 },
      options: {
        showTolls: true,
        showFines: true,
        showRefuels: true,
        showJobs: true,
      },
      enabled: true,
    },
  ],
};
