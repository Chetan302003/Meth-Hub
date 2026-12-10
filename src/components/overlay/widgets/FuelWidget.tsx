import React from 'react';
import { TelemetryData } from '@/hooks/useTelemetry';
import { WidgetConfig } from '@/types/overlay';
import { Fuel, Droplets, AlertTriangle } from 'lucide-react';

interface WidgetProps {
  widget: WidgetConfig;
  telemetry: TelemetryData | null;
  connected: boolean;
  opacity: number;
  units?: 'metric' | 'imperial';
}

export const FuelWidget: React.FC<WidgetProps> = ({
  widget,
  telemetry,
  connected,
  opacity,
  units = 'metric',
}) => {
  const options = widget.options || {};
  const isImperial = units === 'imperial';
  const fuel = telemetry?.truck?.dash?.fuel || 0;
  const capacity = telemetry?.truck?.dash?.fuelCapacity || 1;
  const fuelPercent = capacity > 0 ? Math.round((fuel / capacity) * 100) : 0;

  const rawRange = telemetry?.truck?.dash?.fuelRange || 0;
  const fuelRange = isImperial ? Math.round(rawRange * 0.621371) : Math.round(rawRange);
  const distUnit = isImperial ? 'mi' : 'km';

  const adblue = Math.round(telemetry?.truck?.dash?.adblue || 0);
  const isLowFuel = fuelPercent <= 15;

  const showFuel = options.showFuel !== false;
  const showRange = options.showRange !== false;
  const showAdBlue = options.showAdBlue !== false;

  return (
    <div
      className={`flex items-center gap-2.5 px-3 py-1 rounded-lg border shadow-md text-xs select-none whitespace-nowrap h-8 transition-colors ${
        isLowFuel ? 'border-amber-500' : 'border-white/10'
      }`}
      style={{ backgroundColor: `rgba(9, 14, 23, ${opacity})` }}
    >
      {showFuel && (
        <div className="flex items-center gap-1.5 font-mono">
          {isLowFuel ? (
            <AlertTriangle size={13} className="text-amber-400 animate-pulse shrink-0" />
          ) : (
            <Fuel size={13} className="text-cyan-400 shrink-0" />
          )}
          <span className={`font-bold ${isLowFuel ? 'text-amber-300' : 'text-white'}`}>
            {fuelPercent}%
          </span>
          {showRange && (
            <span className="text-gray-400 text-[10px]">({fuelRange.toLocaleString()} {distUnit})</span>
          )}
        </div>
      )}

      {showAdBlue && adblue > 0 && (
        <div className="flex items-center gap-1 border-l border-white/10 pl-2 font-mono text-[10px] text-blue-300">
          <Droplets size={11} className="text-blue-400" />
          <span>AdBlue {adblue}%</span>
        </div>
      )}
    </div>
  );
};
