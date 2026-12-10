import React, { useState, useEffect, useRef } from 'react';
import { useOverlayConfig } from '@/hooks/useOverlayConfig';
import { OverlayCanvas } from '@/components/overlay/OverlayCanvas';
import { isTauri } from '@/lib/tauri';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { useGlobalTelemetry } from '@/contexts/TelemetryContext';
import { mockTelemetryData } from '@/pages/Overlay';
import {
  isOverlayActive,
  setOverlayActive,
  isOverlayEditMode,
  setOverlayEditMode,
} from '@/lib/overlayManager';
import {
  Minus,
  Plus,
  X,
  Move,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';

const HUD_EDITOR_POS_KEY = 'myhub_hud_editor_pos';

export const OverlayWindow: React.FC = () => {
  const { config, updateStyle, setWidgetPosition, resetConfig } = useOverlayConfig();
  const [isActive, setIsActive] = useState(() => isOverlayActive());
  const [isEditMode, setIsEditMode] = useState(() => isOverlayEditMode());
  const globalTelemetry = useGlobalTelemetry();
  const appWindow = isTauri() ? getCurrentWebviewWindow() : null;

  const toolbarRef = useRef<HTMLDivElement>(null);
  const [toolbarPos, setToolbarPos] = useState<{ x: number; y: number } | null>(() => {
    try {
      const saved = localStorage.getItem(HUD_EDITOR_POS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          return { x: parsed.x, y: parsed.y };
        }
      }
    } catch {}
    return null;
  });
  const [isDraggingToolbar, setIsDraggingToolbar] = useState(false);
  const toolbarDragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    width: number;
    height: number;
  }>({ startX: 0, startY: 0, origX: 0, origY: 0, width: 0, height: 0 });

  // Clamp toolbar position within screen bounds on viewport resize
  useEffect(() => {
    const handleResize = () => {
      setToolbarPos((prev) => {
        if (!prev || !toolbarRef.current) return prev;
        const rect = toolbarRef.current.getBoundingClientRect();
        const maxX = Math.max(8, window.innerWidth - rect.width - 8);
        const maxY = Math.max(8, window.innerHeight - rect.height - 8);
        return {
          x: Math.min(maxX, Math.max(8, prev.x)),
          y: Math.min(maxY, Math.max(8, prev.y)),
        };
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Listen for master active and edit mode events from main Hub window & Rust hotkey
  useEffect(() => {
    const handleActiveChange = (e: any) => {
      setIsActive(Boolean(e.detail?.enabled ?? isOverlayActive()));
    };
    const handleEditModeChange = (e: any) => {
      setIsEditMode(Boolean(e.detail?.editMode ?? isOverlayEditMode()));
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'myhub_overlay_active') {
        setIsActive(e.newValue === 'true');
      } else if (e.key === 'myhub_overlay_edit_mode') {
        setIsEditMode(e.newValue === 'true');
      }
    };
    window.addEventListener('overlay-active-change', handleActiveChange);
    window.addEventListener('overlay-edit-mode-change', handleEditModeChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('overlay-active-change', handleActiveChange);
      window.removeEventListener('overlay-edit-mode-change', handleEditModeChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  // Apply transparent styles to html/body
  useEffect(() => {
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    document.body.style.padding = '0px';
    document.body.style.overflow = 'hidden';

    return () => {
      document.documentElement.style.background = '';
      document.body.style.background = '';
      document.body.style.overflow = '';
    };
  }, []);

  // Monitor game connection, pause & active foreground window status
  const telemetry = globalTelemetry?.telemetry?.data;
  const isGameConnected = Boolean(telemetry?.game?.connected);
  const isGamePaused = Boolean(telemetry?.game?.paused);
  const isGameFocused = telemetry?.game?.focused ?? true;
  // Live driving overlay only shows when connected, not paused, and game has focus
  const isDrivingScreen = isGameConnected && !isGamePaused && isGameFocused;

  // Global keyboard shortcut listener to exit edit mode (Esc or Ctrl+Shift+O)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' ||
        (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'o')
      ) {
        e.preventDefault();
        if (isEditMode) {
          setOverlayEditMode(false);
          setIsEditMode(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEditMode]);

  // Adjust scale
  const handleScaleChange = (delta: number) => {
    const newScale = Math.min(1.6, Math.max(0.6, Number(((config.style?.scale ?? 1.0) + delta).toFixed(2))));
    updateStyle({ scale: newScale });
  };

  // Exit edit mode / Save
  const handleSaveAndExit = async () => {
    await setOverlayEditMode(false);
    setIsEditMode(false);
  };

  // Reset layout + toolbar position
  const handleResetAll = () => {
    resetConfig();
    setToolbarPos(null);
    try {
      localStorage.removeItem(HUD_EDITOR_POS_KEY);
    } catch {}
  };

  // Toolbar pointer drag handlers
  const handleToolbarPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (!toolbarRef.current) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = toolbarRef.current.getBoundingClientRect();
    toolbarDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
      width: rect.width,
      height: rect.height,
    };
    setToolbarPos({ x: Math.round(rect.left), y: Math.round(rect.top) });
    setIsDraggingToolbar(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleToolbarPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingToolbar) return;
    const { startX, startY, origX, origY, width, height } = toolbarDragRef.current;
    const maxX = Math.max(8, window.innerWidth - width - 8);
    const maxY = Math.max(8, window.innerHeight - height - 8);
    const nextX = Math.min(maxX, Math.max(8, origX + (e.clientX - startX)));
    const nextY = Math.min(maxY, Math.max(8, origY + (e.clientY - startY)));
    setToolbarPos({ x: Math.round(nextX), y: Math.round(nextY) });
  };

  const handleToolbarPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingToolbar) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    setIsDraggingToolbar(false);
    setToolbarPos((current) => {
      if (current) {
        try {
          localStorage.setItem(HUD_EDITOR_POS_KEY, JSON.stringify(current));
        } catch {}
      }
      return current;
    });
  };

  // Close overlay completely
  const handleClose = async () => {
    await setOverlayEditMode(false);
    await setOverlayActive(false);
    setIsEditMode(false);
    setIsActive(false);
    if (appWindow) {
      try {
        await appWindow.hide();
      } catch {}
    }
  };

  // 1. If overlay master switch is OFF (and not in edit mode), render nothing
  if (!isActive && !isEditMode) {
    return null;
  }

  // 2. In normal live mode: if not driving (game paused, game disconnected, or Alt-Tabbed), render nothing
  if (!isEditMode && !isDrivingScreen) {
    return null;
  }

  // In edit mode with no live game, use mock telemetry so bars show active data for easy placement
  const activeTelemetry = (!isGameConnected && isEditMode)
    ? mockTelemetryData
    : (telemetry || (isEditMode ? mockTelemetryData : null));

  return (
    <div
      className={`relative w-screen h-screen overflow-hidden select-none bg-transparent ${
        isEditMode ? 'ring-1 ring-cyan-500/20 bg-black/10' : ''
      }`}
    >
      {/* Floating HUD Editor Toolbar - Movable anywhere on screen in Edit Mode */}
      {isEditMode && (
        <div
          ref={toolbarRef}
          onPointerDown={handleToolbarPointerDown}
          onPointerMove={handleToolbarPointerMove}
          onPointerUp={handleToolbarPointerUp}
          onPointerCancel={handleToolbarPointerUp}
          style={
            toolbarPos
              ? { left: `${toolbarPos.x}px`, top: `${toolbarPos.y}px` }
              : { top: '12px', left: '50%', transform: 'translateX(-50%)' }
          }
          className={`fixed z-50 pointer-events-auto animate-in fade-in duration-200 ${
            isDraggingToolbar ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          <div className="flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-black/90 border border-white/20 backdrop-blur-2xl shadow-2xl text-xs text-white">
            {/* Drag Handle */}
            <div
              className="flex items-center gap-1.5 pr-2.5 border-r border-white/10 text-cyan-400 font-semibold select-none"
              title="Drag HUD Editor bar anywhere on screen"
            >
              <Move size={13} />
              <span className="text-[11px] tracking-wide uppercase">HUD Editor</span>
            </div>

            {/* Instruction text */}
            <span className="text-[11px] text-gray-300 hidden sm:inline">
              Drag bars anywhere on screen
            </span>

            {/* Scale Controller */}
            <div className="flex items-center gap-1 px-2 border-l border-white/10 text-gray-300">
              <button
                onClick={() => handleScaleChange(-0.05)}
                className="p-1 rounded hover:bg-white/10 text-gray-400 hover:text-white"
                title="Decrease scale"
              >
                <Minus size={11} />
              </button>
              <span className="font-mono text-[10px] min-w-[28px] text-center text-white">
                {Math.round((config.style?.scale ?? 1.0) * 100)}%
              </span>
              <button
                onClick={() => handleScaleChange(0.05)}
                className="p-1 rounded hover:bg-white/10 text-gray-400 hover:text-white"
                title="Increase scale"
              >
                <Plus size={11} />
              </button>
            </div>

            {/* Reset Positions */}
            <button
              onClick={handleResetAll}
              className="flex items-center gap-1 px-2 py-1 rounded hover:bg-white/10 text-gray-400 hover:text-white text-[11px]"
              title="Reset HUD layout to defaults"
            >
              <RotateCcw size={11} />
              <span>Reset</span>
            </button>

            {/* Save & Exit Button - White colour */}
            <button
              onClick={handleSaveAndExit}
              className="flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white text-black font-bold hover:bg-gray-100 active:bg-gray-200 transition-colors shadow-md text-[11px]"
              title="Save layout and exit edit mode (Esc)"
            >
              <CheckCircle2 size={13} className="text-black" />
              <span>Save & Exit</span>
              <kbd className="px-1 py-0.5 rounded bg-black/10 text-[9px] font-mono text-black font-semibold">Esc</kbd>
            </button>

            {/* Close */}
            <button
              onClick={handleClose}
              className="p-1 ml-0.5 rounded-full hover:bg-rose-500/20 text-gray-400 hover:text-rose-400"
              title="Hide overlay"
            >
              <X size={12} />
            </button>
          </div>
        </div>
      )}

      {/* Main HUD Canvas with Free Dragging in Edit Mode */}
      <OverlayCanvas
        config={config}
        interactive={isEditMode}
        telemetryOverride={activeTelemetry}
        connectedOverride={isGameConnected || isEditMode}
        onPositionChange={setWidgetPosition}
      />
    </div>
  );
};
