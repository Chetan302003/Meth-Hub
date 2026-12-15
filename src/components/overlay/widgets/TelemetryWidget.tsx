import React from 'react';
import { TelemetryData } from '@/hooks/useTelemetry';
import { WidgetConfig } from '@/types/overlay';
import { Compass } from 'lucide-react';

interface WidgetProps {
  widget: WidgetConfig;
  telemetry: TelemetryData | null;
  connected: boolean;
  opacity: number;
  units?: 'metric' | 'imperial';
}

function getCompassCardinal(headingRad: number): string {
  let deg = (headingRad * (180 / Math.PI)) % 360;
  if (deg < 0) deg += 360;
  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const index = Math.round(deg / 45) % 8;
  return `${Math.round(deg)}° ${directions[index]}`;
}

function formatGear(gear: number, displayedGear?: number): string {
  const g = displayedGear !== undefined ? displayedGear : gear;
  if (g === 0) return 'N';
  if (g < 0) return `R${Math.abs(g)}`;
  return `D${g}`;
}

export const TelemetryWidget = React.memo<WidgetProps>(({
  widget,
  telemetry,
  connected,
  opacity,
  units = 'metric',
}) => {
  const options = widget.options || {};
  const isImperial = units === 'imperial';
  const rawSpeedKmh = telemetry?.truck?.dash?.speed || 0;
  const speed = isImperial ? Math.round(rawSpeedKmh * 0.621371) : Math.round(rawSpeedKmh);
  const speedUnit = isImperial ? 'mph' : 'km/h';

  const rawLimit = telemetry?.truck?.navigation?.speedLimit || 0;
  const speedLimit = isImperial ? Math.round(rawLimit * 0.621371) : Math.round(rawLimit);

  const rpm = Math.max(0, Math.round(telemetry?.truck?.dash?.rpm || 0));
  const rawMaxRpm = Number(telemetry?.truck?.dash?.rpmMax || 0);
  const maxRpm = rawMaxRpm >= 1800 && rawMaxRpm <= 3500 ? rawMaxRpm : 2500;
  const rpmPercent = Math.min(100, Math.max(0, (rpm / maxRpm) * 100));

  const getRpmBarColor = (pct: number): string => {
    if (pct > 80) return '#ef4444'; // Bright Red at high revs / redline
    if (pct > 60) return '#f59e0b'; // Amber
    return '#10b981'; // Green in eco / standard band
  };

  const gear = telemetry?.truck?.dash?.gear || 0;
  const displayedGear = telemetry?.truck?.dash?.displayedGear;
  const gearText = formatGear(gear, displayedGear);

  const cruiseActive = Boolean(telemetry?.truck?.inputs?.cruiseControl);
  const compassHeading = telemetry?.truck?.pos?.heading || 0;
  const compassText = getCompassCardinal(compassHeading);

  const showSpeed = options.showSpeed !== false;
  const showLimit = options.showLimit !== false;
  const showGear = options.showGear !== false;
  const showRpm = options.showRpm !== false;
  const showCruise = options.showCruise !== false;
  const showCompass = options.showCompass !== false;

  return (
    <div
      className="flex items-center gap-2.5 px-3 py-1 rounded-lg border border-white/10 shadow-md text-xs select-none whitespace-nowrap h-8"
      style={{ backgroundColor: `rgba(9, 14, 23, ${opacity})` }}
    >
      {/* Speed */}
      {showSpeed && (
        <div className="flex items-baseline gap-1">
          <span className="font-mono text-base font-extrabold text-white leading-none">
            {speed}
          </span>
          <span className="text-[10px] text-gray-400 uppercase font-semibold">{speedUnit}</span>
        </div>
      )}

      {/* Speed Limit */}
      {showLimit && speedLimit > 0 && (
        <div
          className="px-1.5 py-0.5 rounded border border-red-500/80 bg-white text-black text-[10px] font-mono font-bold leading-none shadow-sm"
          title="Speed Limit"
        >
          {speedLimit}
        </div>
      )}

      {/* Gear */}
      {showGear && (
        <div className="border-l border-white/10 pl-2">
          <span className="font-mono text-xs font-bold text-cyan-400 bg-cyan-950/50 px-1.5 py-0.5 rounded border border-cyan-500/30">
            {gearText}
          </span>
        </div>
      )}

      {/* Mini RPM bar */}
      {showRpm && (
        <div className="flex items-center gap-1.5 border-l border-white/10 pl-2">
          <div className="w-16 h-2 rounded bg-black/60 border border-white/10 overflow-hidden relative">
            <div
              className="h-full transition-[width] duration-100 ease-out will-change-[width]"
              style={{ width: `${rpmPercent}%`, backgroundColor: getRpmBarColor(rpmPercent) }}
            />
          </div>
          <span className="font-mono text-[10px] text-gray-300 min-w-[28px] text-right">{rpm}</span>
        </div>
      )}

      {/* Cruise Control badge */}
      {showCruise && cruiseActive && (
        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
          CRUISE
        </span>
      )}

      {/* Compass */}
      {showCompass && (
        <div className="flex items-center gap-1 border-l border-white/10 pl-2 text-[10px] text-gray-300 font-mono">
          <Compass size={11} className="text-cyan-400 shrink-0" />
          <span>{compassText}</span>
        </div>
      )}
    </div>
  );
});
