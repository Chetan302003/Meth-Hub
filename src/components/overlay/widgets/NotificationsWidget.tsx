import React, { useState, useEffect, useRef } from 'react';
import { TelemetryData } from '@/hooks/useTelemetry';
import { WidgetConfig } from '@/types/overlay';
import { Bell } from 'lucide-react';

interface WidgetProps {
  widget: WidgetConfig;
  telemetry: TelemetryData | null;
  connected: boolean;
  opacity: number;
  interactive?: boolean;
}

const NOTIFICATION_DURATION_MS = 2000;

export const NotificationsWidget = React.memo<WidgetProps>(({
  widget,
  telemetry,
  connected,
  opacity,
  interactive = false,
}) => {
  const options = widget.options || {};
  const [latestEvent, setLatestEvent] = useState<{
    text: string;
    time: string;
  } | null>(null);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevEventsRef = useRef<{
    toll: number;
    tollAmount: number;
    fined: number;
    fineAmount: number;
    fuelAmount: number;
    fuelCount: number;
    delivered: number;
    cancelled: number;
    jobEvent: number;
  } | null>(null);

  const showTolls = options.showTolls !== false;
  const showFines = options.showFines !== false;
  const showRefuels = options.showRefuels !== false;
  const showJobs = options.showJobs !== false;

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!connected || interactive) {
      prevEventsRef.current = null;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setLatestEvent(null);
      return;
    }

    const ev = telemetry?.events;
    if (!ev) return;

    const current = {
      toll: Number(ev.toll || 0),
      tollAmount: Number(ev.tollAmount || 0),
      fined: Number(ev.fined || 0),
      fineAmount: Number(ev.fineAmount || 0),
      fuelAmount: Number(ev.fuelAmount || 0),
      fuelCount: Number(ev.fuelCount || 0),
      delivered: Number(ev.delivered || 0),
      cancelled: Number(ev.cancelled || 0),
      jobEvent: Number(ev.jobEvent || 0),
    };

    // Seed baseline on first telemetry snapshot so stale session totals do not trigger a notification
    if (!prevEventsRef.current) {
      prevEventsRef.current = current;
      return;
    }

    const prev = prevEventsRef.current;
    prevEventsRef.current = current;

    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    let nextMessage: string | null = null;

    if (showTolls && (current.toll > prev.toll || current.tollAmount > prev.tollAmount)) {
      const delta = current.tollAmount - prev.tollAmount;
      nextMessage = delta > 0 ? `Toll: €${Math.abs(delta).toLocaleString()}` : 'Toll Paid';
    } else if (showFines && (current.fined > prev.fined || current.fineAmount > prev.fineAmount)) {
      const delta = current.fineAmount - prev.fineAmount;
      nextMessage = delta > 0 ? `Fine: €${Math.abs(delta).toLocaleString()}` : 'Traffic Fine';
    } else if (
      showRefuels &&
      (current.fuelCount > prev.fuelCount || current.fuelAmount > prev.fuelAmount)
    ) {
      const delta = current.fuelAmount - prev.fuelAmount;
      const refuelLitres = delta > 0 ? delta : Number(ev.lastRefuelAmount || 0);
      nextMessage = refuelLitres > 0 ? `Refueled: ${Math.round(refuelLitres)} L` : 'Fuel Refilled';
    } else if (showJobs && ((current.jobEvent === 1 && prev.jobEvent !== 1) || current.delivered > prev.delivered)) {
      nextMessage = 'Job Delivered';
    } else if (showJobs && ((current.jobEvent === 2 && prev.jobEvent !== 2) || current.cancelled > prev.cancelled)) {
      nextMessage = 'Job Cancelled';
    }

    if (nextMessage) {
      setLatestEvent({
        text: nextMessage,
        time: timeStr,
      });

      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        setLatestEvent(null);
        timerRef.current = null;
      }, NOTIFICATION_DURATION_MS);
    }
  }, [
    telemetry?.events?.toll,
    telemetry?.events?.tollAmount,
    telemetry?.events?.fined,
    telemetry?.events?.fineAmount,
    telemetry?.events?.fuelAmount,
    telemetry?.events?.fuelCount,
    telemetry?.events?.lastRefuelAmount,
    telemetry?.events?.delivered,
    telemetry?.events?.cancelled,
    telemetry?.events?.jobEvent,
    connected,
    interactive,
    showTolls,
    showFines,
    showRefuels,
    showJobs,
  ]);

  // Only show during live driving when a notification is active; keep visible in edit mode so user can position it
  if (!latestEvent && !interactive) return null;

  return (
    <div
      className="flex items-center gap-2 px-3 py-1 rounded-lg border border-white/10 shadow-md text-xs select-none whitespace-nowrap h-7 text-gray-300 animate-in fade-in duration-150"
      style={{ backgroundColor: `rgba(9, 14, 23, ${opacity})` }}
    >
      <Bell size={12} className="text-cyan-400 shrink-0" />
      {latestEvent ? (
        <span className="font-medium text-white">
          {latestEvent.text}{' '}
          <span className="font-mono text-[10px] text-gray-400">({latestEvent.time})</span>
        </span>
      ) : (
        <span className="text-[11px] text-gray-400">Road Feed</span>
      )}
    </div>
  );
});
