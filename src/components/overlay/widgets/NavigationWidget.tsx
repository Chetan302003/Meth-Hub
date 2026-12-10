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
}

export const NavigationWidget: React.FC<WidgetProps> = ({
  widget,
  telemetry,
  connected,
  opacity,
  units = 'metric',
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

  return (
    <div
      className={`flex items-center gap-2 px-3 py-1 rounded-lg border shadow-md text-xs select-none whitespace-nowrap h-7 animate-in fade-in ${
        isOverSpeed
          ? 'border-red-500 text-rose-200'
          : 'border-cyan-500/50 text-cyan-200'
      }`}
      style={{ backgroundColor: `rgba(9, 14, 23, ${opacity})` }}
    >
      {isOverSpeed && (
        <>
          <Gauge size={13} className="text-rose-400 shrink-0" />
          <span className="font-bold text-white uppercase text-[11px]">Speed Limit:</span>
          <span className="font-mono font-bold text-rose-300">{speed} / {limit} {speedUnit}</span>
        </>
      )}

      {isImminentArrival && !isOverSpeed && (
        <>
          <MapPin size={13} className="text-emerald-400 animate-pulse shrink-0" />
          <span className="font-bold text-white text-[11px]">Approaching:</span>
          <span className="font-mono text-emerald-300">{remainingDist.toFixed(1)} {isImperial ? 'mi' : 'km'}</span>
        </>
      )}

      {isFatigueAlert && !isOverSpeed && !isImminentArrival && (
        <>
          <Clock size={13} className="text-amber-400 animate-pulse shrink-0" />
          <span className="font-bold text-white text-[11px]">Rest in:</span>
          <span className="font-mono text-amber-300">{restMinutes} min</span>
        </>
      )}
    </div>
  );
};
