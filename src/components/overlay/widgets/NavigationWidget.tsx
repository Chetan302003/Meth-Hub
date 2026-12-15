import React from 'react';
import { TelemetryData } from '@/hooks/useTelemetry';
import { WidgetConfig } from '@/types/overlay';
import { Gauge, MapPin, Clock } from 'lucide-react';

interface WidgetProps {
  widget: WidgetConfig;
  telemetry: TelemetryData | null;
  connected: boolean;
  opacity: number;
  units?: 'metric' | 'imperial';
  interactive?: boolean;
}

export const NavigationWidget = React.memo<WidgetProps>(({
  widget,
  telemetry,
  connected,
  opacity,
  units = 'metric',
  interactive = false,
}) => {
  const isImperial = units === 'imperial';
  const speedKmh = telemetry?.truck?.dash?.speed || 0;
  const speedLimit = telemetry?.truck?.navigation?.speedLimit || 0;
  const speed = isImperial ? Math.round(speedKmh * 0.621371) : Math.round(speedKmh);
  const limit = isImperial ? Math.round(speedLimit * 0.621371) : Math.round(speedLimit);
  const speedUnit = isImperial ? 'mph' : 'km/h';

  const rawDist = Number(telemetry?.truck?.navigation?.distance || 0);
  const distanceKm = Math.max(0, rawDist) / 1000;
  const remainingDist = isImperial ? distanceKm * 0.621371 : distanceKm;

  const nextRestStop = telemetry?.game?.nextRestStop || 0;
  const restMinutes = nextRestStop > 3600 ? Math.round(nextRestStop / 60) : nextRestStop;

  const isOverSpeed = limit > 0 && speed > limit + 3;
  const isImminentArrival = remainingDist > 0 && remainingDist <= 5;
  const isFatigueAlert = restMinutes > 0 && restMinutes <= 30;

  if (!isOverSpeed && !isImminentArrival && !isFatigueAlert) return null;

  const hasAlert = isOverSpeed || isImminentArrival || isFatigueAlert;
  if (!hasAlert && !interactive) return null;

  return (
    <div className="flex flex-col gap-1.5 select-none whitespace-nowrap">
      {!hasAlert && interactive && (
        <div
          className="flex items-center gap-2 px-3 py-1 rounded-lg border border-cyan-500/40 shadow-md text-xs h-7 text-gray-300"
          style={{ backgroundColor: `rgba(9, 14, 23, ${opacity})` }}
        >
          <Gauge size={13} className="text-cyan-400 shrink-0" />
          <span className="text-[11px] text-gray-400">Road Alerts</span>
        </div>
      )}

      {isOverSpeed && (
        <div
          className="flex items-center gap-2 px-3 py-1 rounded-lg border border-red-500 text-rose-200 shadow-md text-xs h-7 animate-in fade-in"
          style={{ backgroundColor: `rgba(9, 14, 23, ${opacity})` }}
        >
          <Gauge size={13} className="text-rose-400 shrink-0" />
          <span className="font-bold text-white uppercase text-[11px]">Speed Limit:</span>
          <span className="font-mono font-bold text-rose-300">{speed} / {limit} {speedUnit}</span>
        </div>
      )}

      {isImminentArrival && (
        <div
          className="flex items-center gap-2 px-3 py-1 rounded-lg border border-cyan-500/50 text-cyan-200 shadow-md text-xs h-7 animate-in fade-in"
          style={{ backgroundColor: `rgba(9, 14, 23, ${opacity})` }}
        >
          <MapPin size={13} className="text-emerald-400 shrink-0" />
          <span className="font-bold text-white text-[11px]">Approaching:</span>
          <span className="font-mono text-emerald-300">{remainingDist.toFixed(1)} {isImperial ? 'mi' : 'km'}</span>
        </div>
      )}

      {isFatigueAlert && (
        <div
          className="flex items-center gap-2 px-3 py-1 rounded-lg border border-amber-500/50 text-amber-200 shadow-md text-xs h-7 animate-in fade-in"
          style={{ backgroundColor: `rgba(9, 14, 23, ${opacity})` }}
        >
          <Clock size={13} className="text-amber-400 animate-glow shrink-0" />
          <span className="font-bold text-white text-[11px]">Rest in:</span>
          <span className="font-mono text-amber-300">{restMinutes} min</span>
        </div>
      )}
    </div>
  );
});
