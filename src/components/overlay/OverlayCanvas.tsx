import React, { useState, useRef, useCallback } from 'react';
import { OverlayConfig, WidgetConfig, WidgetPosition } from '@/types/overlay';
import { TelemetryData } from '@/hooks/useTelemetry';
import { useGlobalTelemetry } from '@/contexts/TelemetryContext';
import { SessionWidget } from './widgets/SessionWidget';
import { TelemetryWidget } from './widgets/TelemetryWidget';
import { IndicatorsWidget } from './widgets/IndicatorsWidget';
import { JobWidget } from './widgets/JobWidget';
import { FuelWidget } from './widgets/FuelWidget';
import { ConditionWidget } from './widgets/ConditionWidget';
import { NotificationsWidget } from './widgets/NotificationsWidget';
import { NavigationWidget } from './widgets/NavigationWidget';
import { GripHorizontal } from 'lucide-react';

interface OverlayCanvasProps {
  config: OverlayConfig;
  telemetryOverride?: TelemetryData | null;
  connectedOverride?: boolean;
  interactive?: boolean;
  onPositionChange?: (id: string, position: WidgetPosition) => void;
  className?: string;
}

export const OverlayCanvas: React.FC<OverlayCanvasProps> = ({
  config,
  telemetryOverride,
  connectedOverride,
  interactive = false,
  onPositionChange,
  className = '',
}) => {
  let globalTelemetry: any = null;
  try {
    globalTelemetry = useGlobalTelemetry();
  } catch {
    // If rendered outside TelemetryProvider
  }

  const telemetry: TelemetryData | null =
    telemetryOverride !== undefined ? telemetryOverride : globalTelemetry?.telemetry?.data || null;

  const connected: boolean =
    connectedOverride !== undefined ? connectedOverride : globalTelemetry?.telemetry?.connected || false;

  const opacity = typeof config.style?.backgroundOpacity === 'number'
    ? Math.min(1, Math.max(0.1, config.style.backgroundOpacity))
    : 0.85;
  const scale = config.style?.scale ?? 1.0;
  const units = config.style?.units ?? 'metric';

  const containerRef = useRef<HTMLDivElement>(null);
  const [draggingWidgetId, setDraggingWidgetId] = useState<string | null>(null);
  const dragStartRef = useRef<{ startX: number; startY: number; origPosX: number; origPosY: number }>({
    startX: 0,
    startY: 0,
    origPosX: 0,
    origPosY: 0,
  });

  // Calculate default percentage position if none specified
  const getWidgetPos = useCallback(
    (widget: WidgetConfig): WidgetPosition => {
      if (widget.position) return widget.position;
      switch (widget.anchor) {
        case 'top-left':
          return { x: 2, y: 2 };
        case 'top-center':
          return { x: 45, y: 2 };
        case 'top-right':
          return { x: 70, y: 2 };
        case 'bottom-left':
          return { x: 2, y: 92 };
        case 'bottom-right':
          return { x: 75, y: 92 };
        default:
          return { x: 50, y: 50 };
      }
    },
    []
  );

  // Dragging handlers
  const handlePointerDown = (e: React.PointerEvent, widget: WidgetConfig) => {
    if (!interactive) return;
    e.preventDefault();
    e.stopPropagation();

    const currentPos = getWidgetPos(widget);
    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origPosX: currentPos.x,
      origPosY: currentPos.y,
    };
    setDraggingWidgetId(widget.id);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent, widget: WidgetConfig) => {
    if (!interactive || draggingWidgetId !== widget.id || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const deltaX = e.clientX - dragStartRef.current.startX;
    const deltaY = e.clientY - dragStartRef.current.startY;

    const deltaXPercent = (deltaX / rect.width) * 100;
    const deltaYPercent = (deltaY / rect.height) * 100;

    const newX = Math.min(96, Math.max(0.5, dragStartRef.current.origPosX + deltaXPercent));
    const newY = Math.min(96, Math.max(0.5, dragStartRef.current.origPosY + deltaYPercent));

    if (onPositionChange) {
      onPositionChange(widget.id, {
        x: Number(newX.toFixed(1)),
        y: Number(newY.toFixed(1)),
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (draggingWidgetId) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {}
      setDraggingWidgetId(null);
    }
  };

  // Helper to render widget by type
  const renderWidgetContent = (widget: WidgetConfig) => {
    const props = {
      widget,
      telemetry,
      connected,
      opacity,
      units,
      interactive,
    };

    switch (widget.type) {
      case 'session':
        return <SessionWidget key={widget.id} {...props} />;
      case 'telemetry':
        return <TelemetryWidget key={widget.id} {...props} />;
      case 'indicators':
        return <IndicatorsWidget key={widget.id} {...props} />;
      case 'job':
        return <JobWidget key={widget.id} {...props} />;
      case 'fuel':
        return <FuelWidget key={widget.id} {...props} />;
      case 'condition':
        return <ConditionWidget key={widget.id} {...props} />;
      case 'notifications':
        return <NotificationsWidget key={widget.id} {...props} />;
      case 'navigation':
        return <NavigationWidget key={widget.id} {...props} />;
      default:
        return null;
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden select-none font-sans ${
        interactive ? 'pointer-events-auto' : 'pointer-events-none'
      } ${className}`}
    >
      {config.widgets
        .filter((w) => w.enabled !== false && (w.type as string) !== 'brand' && (w.type as string) !== 'media')
        .map((widget) => {
          const pos = getWidgetPos(widget);
          const isDragging = draggingWidgetId === widget.id;

          return (
            <div
              key={widget.id}
              onPointerDown={(e) => handlePointerDown(e, widget)}
              onPointerMove={(e) => handlePointerMove(e, widget)}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`absolute transition-shadow transition-transform ${
                interactive
                  ? 'cursor-grab active:cursor-grabbing hover:ring-1 hover:ring-cyan-400/50 hover:shadow-lg rounded-lg'
                  : 'pointer-events-none'
              } ${isDragging ? 'z-50 scale-105' : 'z-20'}`}
              style={{
                left: `${pos.x}%`,
                top: `${pos.y}%`,
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
              }}
              title={interactive ? 'Click and drag to position anywhere on screen' : undefined}
            >
              <div className="relative group">
                {renderWidgetContent(widget)}
                {interactive && (
                  <div className="absolute -top-1.5 -right-1.5 opacity-0 group-hover:opacity-100 transition-opacity p-0.5 bg-black/80 rounded border border-white/20 text-cyan-400 pointer-events-none">
                    <GripHorizontal size={10} />
                  </div>
                )}
              </div>
            </div>
          );
        })}
    </div>
  );
};
