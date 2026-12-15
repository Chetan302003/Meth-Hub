import React from 'react';
import { TelemetryData } from '@/hooks/useTelemetry';
import { WidgetConfig } from '@/types/overlay';
import { Wrench, AlertTriangle } from 'lucide-react';

interface WidgetProps {
  widget: WidgetConfig;
  telemetry: TelemetryData | null;
  connected: boolean;
  opacity: number;
}

export const ConditionWidget = React.memo<WidgetProps>(({
  widget,
  telemetry,
  connected,
  opacity,
}) => {
  const options = widget.options || {};
  const rawTruckDamage = Number(telemetry?.truck?.damage?.total || 0);
  const truckDamage = Math.round(rawTruckDamage);

  const isPassenger = Boolean(telemetry?.busJob?.active) || (telemetry?.job?.cargoId === 'passengers' && (!telemetry?.trailer || telemetry.trailer.length === 0));
  const sat = telemetry?.busJob?.passengerSatisfaction ?? (telemetry?.job as any)?.passengerSatisfaction;
  let passengerDamage = 0;
  if (sat !== undefined && sat > 0) {
    const satPct = sat <= 1.0 ? sat * 100 : sat;
    passengerDamage = Math.max(0, 100 - satPct);
  }

  const jobCargoDamage = isPassenger ? passengerDamage : Number(telemetry?.job?.cargoDamageLive ?? telemetry?.job?.cargoDamage ?? 0);
  const trailerCargoDamage = isPassenger ? 0 : Number(telemetry?.trailer?.[0]?.cargoDamage ?? 0);
  const trailerChassisDamage = isPassenger ? 0 : Number(telemetry?.trailer?.[0]?.damage ?? 0);

  // Highest of live cargo damage, trailer cargo damage, or trailer chassis wear
  const rawCargoDamage = Math.max(jobCargoDamage, trailerCargoDamage, trailerChassisDamage);
  const cargoDamage = Math.round(rawCargoDamage);

  const hasHighDamage = truckDamage >= 10 || cargoDamage > 0;

  const showTruckDamage = options.showTruckDamage !== false;
  const showCargoDamage = options.showCargoDamage !== false;

  return (
    <div
      className={`flex items-center gap-2.5 px-3 py-1 rounded-lg border shadow-md text-xs select-none whitespace-nowrap h-8 transition-colors ${
        hasHighDamage ? 'border-rose-500' : 'border-white/10'
      }`}
      style={{ backgroundColor: `rgba(9, 14, 23, ${opacity})` }}
    >
      {showTruckDamage && (
        <div className="flex items-center gap-1.5 font-mono">
          {hasHighDamage ? (
            <AlertTriangle size={13} className="text-rose-400 shrink-0" />
          ) : (
            <Wrench size={13} className="text-cyan-400 shrink-0" />
          )}
          <span className="text-[11px] text-gray-300 font-sans">Vehicle:</span>
          <span
            className={`font-bold ${
              truckDamage >= 10 ? 'text-rose-400' : truckDamage >= 5 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {truckDamage}%
          </span>
        </div>
      )}

      {showCargoDamage && (
        <div className={`flex items-center gap-1.5 font-mono ${showTruckDamage ? 'border-l border-white/10 pl-2' : ''}`}>
          <span className="text-[11px] text-gray-300 font-sans">{isPassenger ? 'Passengers:' : 'Cargo:'}</span>
          <span className={`font-bold ${cargoDamage > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
            {cargoDamage}%
          </span>
        </div>
      )}
    </div>
  );
});
