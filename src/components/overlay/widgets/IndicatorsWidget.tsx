import React from 'react';
import { TelemetryData } from '@/hooks/useTelemetry';
import { WidgetConfig } from '@/types/overlay';
import { ArrowLeft, ArrowRight, Siren } from 'lucide-react';

interface WidgetProps {
  widget: WidgetConfig;
  telemetry: TelemetryData | null;
  connected: boolean;
  opacity: number;
}

export const IndicatorsWidget = React.memo<WidgetProps>(({
  widget,
  telemetry,
  connected,
  opacity,
}) => {
  const options = widget.options || {};
  const lights = telemetry?.truck?.lights;

  const leftBlinker = Boolean(lights?.lblinker || lights?.hazard);
  const rightBlinker = Boolean(lights?.rblinker || lights?.hazard);
  const lowBeam = Boolean(lights?.lowBeam);
  const highBeam = Boolean(lights?.highBeam);
  const parkingBrake = Boolean(
    telemetry?.truck?.inputs?.parkingBrake ??
    (telemetry?.truck?.inputs as any)?.parking_brake ??
    false
  );
  const beaconActive = Boolean(lights?.beacon);

  const showSignals = options.showSignals !== false;
  const showBrakes = options.showBrakes !== false;
  const showLights = options.showLights !== false;
  const showBeacon = options.showBeacon !== false;

  return (
    <div
      className="flex items-center gap-2 px-2.5 py-1 rounded-lg border border-white/10 shadow-md text-xs select-none whitespace-nowrap h-8"
      style={{ backgroundColor: `rgba(9, 14, 23, ${opacity})` }}
    >
      {/* Left Blinker */}
      {showSignals && (
        <div
          className={`p-1 rounded transition-colors ${
            leftBlinker ? 'text-emerald-400 bg-emerald-500/20' : 'text-gray-600'
          }`}
          title="Left Blinker"
        >
          <ArrowLeft size={13} />
        </div>
      )}

      {/* Parking Brake */}
      {showBrakes && (
        <span
          className={`font-mono font-bold text-[10px] px-1.5 py-0.5 rounded border transition-colors ${
            parkingBrake ? 'border-red-500 bg-red-500/20 text-red-400 font-extrabold' : 'border-white/10 text-gray-600'
          }`}
          title={parkingBrake ? 'Parking Brake Engaged (P)' : 'Parking Brake Released (P)'}
        >
          (P)
        </span>
      )}

      {/* Headlights: Dual dot LEDs */}
      {showLights && (
        <div
          className="flex items-center gap-2 px-2 py-0.5 rounded bg-black/40 border border-white/10"
          title={`Low Beam: ${lowBeam ? 'ON' : 'OFF'} | High Beam: ${highBeam ? 'ON' : 'OFF'}`}
        >
          {/* Low Beam LED + tiny label */}
          <div className="flex items-center gap-1">
            <span
              className={`w-2 h-2 rounded-full transition-colors ${
                lowBeam ? 'bg-emerald-500' : 'bg-gray-700'
              }`}
            />
            <span className={`text-[9px] font-mono font-bold ${lowBeam ? 'text-emerald-400' : 'text-gray-500'}`}>
              LOW
            </span>
          </div>

          {/* Separator */}
          <span className="w-px h-2.5 bg-white/10" />

          {/* High Beam LED + tiny label */}
          <div className="flex items-center gap-1">
            <span
              className={`w-2 h-2 rounded-full transition-colors ${
                highBeam ? 'bg-sky-400' : 'bg-gray-700'
              }`}
            />
            <span className={`text-[9px] font-mono font-bold ${highBeam ? 'text-sky-300' : 'text-gray-500'}`}>
              HIGH
            </span>
          </div>
        </div>
      )}

      {/* Beacon Light */}
      {showBeacon && (
        <div
          className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition-all ${
            beaconActive
              ? 'text-yellow-400 bg-yellow-400/20 border border-yellow-400/40'
              : 'text-gray-600'
          }`}
          title={beaconActive ? 'Beacon Active' : 'Beacon Off'}
        >
          <Siren size={13} className={beaconActive ? 'text-yellow-400' : ''} />
          {beaconActive && <span className="text-[9px] font-bold tracking-wider text-yellow-300">BEACON</span>}
        </div>
      )}

      {/* Right Blinker */}
      {showSignals && (
        <div
          className={`p-1 rounded transition-colors ${
            rightBlinker ? 'text-emerald-400 bg-emerald-500/20' : 'text-gray-600'
          }`}
          title="Right Blinker"
        >
          <ArrowRight size={13} />
        </div>
      )}
    </div>
  );
});
