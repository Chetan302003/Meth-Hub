import { useState, useEffect, useCallback } from 'react';
import { OverlayConfig, DEFAULT_OVERLAY_CONFIG, WidgetType, WidgetAnchor, WidgetPosition } from '@/types/overlay';
import { isTauri } from '@/lib/tauri';

const STORAGE_KEY = 'myhub-overlay-config-v2';

function broadcastConfig(config: OverlayConfig) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {}
  window.dispatchEvent(new CustomEvent('overlay-config-change', { detail: config }));
  if (isTauri()) {
    import('@tauri-apps/api/event').then(({ emit }) => {
      emit('overlay-config-changed', config).catch(() => {});
    }).catch(() => {});
  }
}

const VALID_WIDGET_TYPES = new Set([
  'session',
  'telemetry',
  'indicators',
  'job',
  'fuel',
  'condition',
  'navigation',
  'notifications',
]);

function sanitizeConfig(config: OverlayConfig): OverlayConfig {
  const sanitizedWidgets = (config.widgets || []).filter(
    (w) =>
      w &&
      VALID_WIDGET_TYPES.has(w.type as any) &&
      (w.type as string) !== 'media' &&
      (w.type as string) !== 'brand'
  );
  return {
    ...config,
    widgets: sanitizedWidgets,
  };
}

export function useOverlayConfig() {
  const [config, setConfig] = useState<OverlayConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.widgets)) {
          const merged: OverlayConfig = {
            ...DEFAULT_OVERLAY_CONFIG,
            ...parsed,
            style: {
              ...DEFAULT_OVERLAY_CONFIG.style,
              ...(parsed.style || {}),
            },
          };
          const cleaned = sanitizeConfig(merged);
          // If cleaned removed legacy/ghost widgets like media, persist immediately
          if (cleaned.widgets.length !== parsed.widgets.length) {
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
            } catch {}
          }
          return cleaned;
        }
      }
    } catch (e) {
      console.warn('Failed to parse overlay config, using default', e);
    }
    return DEFAULT_OVERLAY_CONFIG;
  });

  // Listen for storage changes & cross-window updates
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          setConfig(sanitizeConfig(parsed));
        } catch {
          // ignore
        }
      }
    };
    const handleCustom = (e: any) => {
      if (e.detail) {
        setConfig(sanitizeConfig(e.detail));
      }
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener('overlay-config-change', handleCustom);

    let unlisten: (() => void) | null = null;
    if (isTauri()) {
      import('@tauri-apps/api/event').then(({ listen }) => {
        listen<OverlayConfig>('overlay-config-changed', (event) => {
          if (event.payload) {
            setConfig(sanitizeConfig(event.payload));
          }
        }).then((fn) => {
          unlisten = fn;
        }).catch(() => {});
      }).catch(() => {});
    }

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('overlay-config-change', handleCustom);
      if (unlisten) unlisten();
    };
  }, []);

  const saveConfig = useCallback((newConfig: OverlayConfig) => {
    const cleaned = sanitizeConfig(newConfig);
    setConfig(cleaned);
    broadcastConfig(cleaned);
  }, []);

  const updateStyle = useCallback(
    (styleUpdates: Partial<OverlayConfig['style']>) => {
      setConfig((prev) => {
        const updated = {
          ...prev,
          style: {
            ...prev.style,
            ...styleUpdates,
          },
        };
        broadcastConfig(updated);
        return updated;
      });
    },
    []
  );

  const toggleWidget = useCallback((idOrType: string, forcedState?: boolean) => {
    setConfig((prev) => {
      const updatedWidgets = prev.widgets.map((w) => {
        if (w.id === idOrType || w.type === idOrType) {
          return {
            ...w,
            enabled: forcedState !== undefined ? forcedState : !(w.enabled ?? true),
          };
        }
        return w;
      });
      const updated = { ...prev, widgets: updatedWidgets };
      broadcastConfig(updated);
      return updated;
    });
  }, []);

  const setWidgetAnchor = useCallback(
    (idOrType: string, anchor: WidgetAnchor) => {
      setConfig((prev) => {
        const updatedWidgets = prev.widgets.map((w) =>
          w.id === idOrType || w.type === idOrType ? { ...w, anchor } : w
        );
        const updated = { ...prev, widgets: updatedWidgets };
        broadcastConfig(updated);
        return updated;
      });
    },
    []
  );

  const setWidgetPosition = useCallback(
    (idOrType: string, position: WidgetPosition) => {
      setConfig((prev) => {
        const updatedWidgets = prev.widgets.map((w) =>
          w.id === idOrType || w.type === idOrType ? { ...w, position } : w
        );
        const updated = { ...prev, widgets: updatedWidgets };
        broadcastConfig(updated);
        return updated;
      });
    },
    []
  );

  const setWidgetOption = useCallback(
    (idOrType: string, optionKey: string, value: any) => {
      setConfig((prev) => {
        const updatedWidgets = prev.widgets.map((w) => {
          if (w.id === idOrType || w.type === idOrType) {
            return {
              ...w,
              options: {
                ...w.options,
                [optionKey]: value,
              },
            };
          }
          return w;
        });
        const updated = { ...prev, widgets: updatedWidgets };
        broadcastConfig(updated);
        return updated;
      });
    },
    []
  );

  const resetConfig = useCallback(() => {
    saveConfig(DEFAULT_OVERLAY_CONFIG);
  }, [saveConfig]);

  return {
    config,
    setConfig: saveConfig,
    saveConfig,
    updateStyle,
    toggleWidget,
    setWidgetAnchor,
    setWidgetPosition,
    setWidgetOption,
    resetConfig,
    resetToDefault: resetConfig,
  };
}
