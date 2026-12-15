import React from 'react';
import { TelemetryData } from '@/hooks/useTelemetry';
import { WidgetConfig } from '@/types/overlay';
import { Package, ArrowRight, MapPin, Clock } from 'lucide-react';

interface WidgetProps {
  widget: WidgetConfig;
  telemetry: TelemetryData | null;
  connected: boolean;
  opacity: number;
  units?: 'metric' | 'imperial';
}

function formatEta(seconds: number): string {
  if (seconds <= 0) return '--';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export const JobWidget = React.memo<WidgetProps>(({
  widget,
  telemetry,
  connected,
  opacity,
  units = 'metric',
}) => {
  const options = widget.options || {};
  const isImperial = units === 'imperial';
  const job = telemetry?.job;
  const isJobActive = !!(job?.active || telemetry?.busJob?.active);

  if (!job || !isJobActive) {
    return (
      <div
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/10 shadow-md text-xs select-none whitespace-nowrap h-7 text-gray-400 font-mono"
        style={{ backgroundColor: `rgba(9, 14, 23, ${opacity})` }}
      >
        <Package size={12} className="text-gray-500" />
        <span>FREE ROAM</span>
      </div>
    );
  }

  const rawMass = job.cargoMass || 0;
  const isPassengerJob = Boolean(telemetry?.busJob?.active) || (job.cargoId === 'passengers' && (!telemetry?.trailer || telemetry.trailer.length === 0));
  const passengerCount = telemetry?.busJob?.passengersEnteringPlanned ?? Math.round(rawMass / 75);
  const massTonnes = rawMass > 500 ? (rawMass / 1000).toFixed(1) : rawMass.toFixed(1);
  const jobIncome = job.income || job.revenue || 0;

  const rawDistM = Number(telemetry?.truck?.navigation?.distance || 0);
  const distanceKm = Math.max(0, rawDistM) / 1000;
  // When under 100 meters to destination, display 0 instead of numbers in KM
  const displayDist = rawDistM < 100 ? 0 : (isImperial ? Math.round(distanceKm * 0.621371) : Math.round(distanceKm));
  const distUnit = isImperial ? 'mi' : 'km';

  const etaSeconds = telemetry?.truck?.navigation?.time || 0;
  const etaText = formatEta(etaSeconds);

  const showCargo = options.showCargo !== false;
  const showDestination = options.showDestination !== false;
  const showDistance = options.showDistance !== false;
  const showEta = options.showEta !== false;

  return (
    <div
      className="flex items-center gap-2.5 px-3 py-1 rounded-lg border border-white/10 shadow-md text-xs select-none whitespace-nowrap h-8"
      style={{ backgroundColor: `rgba(9, 14, 23, ${opacity})` }}
    >
      {/* Cargo & Tonnes / Passengers */}
      {showCargo && (
        <div className="flex items-center gap-1.5">
          <Package size={13} className="text-cyan-400 shrink-0" />
          <span className="font-semibold text-white truncate max-w-[150px]">{job.cargo || 'Cargo'}</span>
          <span className="font-mono text-[10px] text-gray-400">
            {isPassengerJob ? `(${passengerCount} pax)` : `(${massTonnes}t)`}
          </span>
        </div>
      )}

      {/* Income */}
      {jobIncome > 0 && (
        <div className="flex items-center border-l border-white/10 pl-2 font-mono text-emerald-400 font-semibold">
          <span>${jobIncome.toLocaleString()}</span>
        </div>
      )}

      {/* Destination */}
      {showDestination && (
        <div className="flex items-center gap-1 border-l border-white/10 pl-2 text-gray-300">
          <ArrowRight size={11} className="text-gray-500" />
          <span className="font-bold text-cyan-300 truncate max-w-[120px]">{job.destination || 'Destination'}</span>
        </div>
      )}

      {/* Remaining Distance & ETA */}
      {(showDistance || showEta) && (
        <div className="flex items-center gap-1.5 border-l border-white/10 pl-2 font-mono text-gray-200">
          {showDistance && (
            <>
              <MapPin size={11} className="text-emerald-400" />
              <span>{displayDist} {distUnit}</span>
            </>
          )}
          {showDistance && showEta && <span className="text-gray-500">•</span>}
          {showEta && (
            <>
              <Clock size={11} className="text-amber-400" />
              <span>{etaText}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
});
