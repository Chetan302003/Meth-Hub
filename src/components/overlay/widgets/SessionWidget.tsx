import React, { useState, useEffect } from 'react';
import { TelemetryData } from '@/hooks/useTelemetry';
import { WidgetConfig } from '@/types/overlay';
import { isTauri } from '@/lib/tauri';
import { invoke } from '@tauri-apps/api/core';
import { Clock } from 'lucide-react';

interface WidgetProps {
  widget: WidgetConfig;
  telemetry: TelemetryData | null;
  connected: boolean;
  opacity: number;
}

export const SessionWidget = React.memo<WidgetProps>(({
  widget,
  opacity,
}) => {
  const options = widget.options || {};
  const [timeStr, setTimeStr] = useState('');
  const [mpLauncher, setMpLauncher] = useState<string | null>(null);

  const showClock = options.showClock !== false;
  const showLauncher = options.showLauncher !== false;

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!showLauncher || !isTauri()) {
      setMpLauncher(null);
      return;
    }

    let cancelled = false;
    const pollLauncher = async () => {
      try {
        const launcher = await invoke<string | null>('get_mp_launcher');
        if (!cancelled) {
          setMpLauncher(launcher && launcher.trim() ? launcher.trim() : null);
        }
      } catch {
        if (!cancelled) {
          setMpLauncher(null);
        }
      }
    };

    pollLauncher();
    const interval = setInterval(pollLauncher, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [showLauncher]);

  const hasLauncher = showLauncher && Boolean(mpLauncher);

  if (!showClock && !hasLauncher) {
    return null;
  }

  return (
    <div
      className="flex items-center gap-2 px-2.5 py-1 rounded-lg border border-white/10 shadow-md text-xs select-none whitespace-nowrap h-7"
      style={{ backgroundColor: `rgba(9, 14, 23, ${opacity})` }}
    >
      {showClock && (
        <div className="flex items-center gap-1.5 text-slate-200 font-mono">
          <Clock size={12} className="text-cyan-400 shrink-0" />
          <span className="font-semibold text-white tracking-wide text-xs">{timeStr}</span>
        </div>
      )}

      {showClock && hasLauncher && (
        <span className="text-white/20 select-none">|</span>
      )}

      {hasLauncher && (
        <span
          className={`font-semibold tracking-wide text-[11px] ${
            mpLauncher === 'TrucklineMP' ? 'text-emerald-400' : 'text-sky-400'
          }`}
        >
          {mpLauncher}
        </span>
      )}
    </div>
  );
});
