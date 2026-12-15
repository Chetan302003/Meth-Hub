import { useState, useEffect, useCallback } from 'react';

const CHART_ANIMATIONS_KEY = 'meth_chart_animations';
const CHART_ANIMATIONS_EVENT = 'meth-chart-animations-change';

export function getChartAnimationsEnabled(): boolean {
  try {
    return localStorage.getItem(CHART_ANIMATIONS_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setChartAnimationsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(CHART_ANIMATIONS_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent(CHART_ANIMATIONS_EVENT, { detail: { enabled } }));
  } catch {
    // Ignore storage errors
  }
}

/** Returns whether Recharts animations are enabled (defaults to false for smoother performance). */
export function useChartAnimations(): [boolean, (enabled: boolean) => void] {
  const [enabled, setEnabled] = useState<boolean>(getChartAnimationsEnabled);

  useEffect(() => {
    const onCustomChange = (e: Event) => {
      const detail = (e as CustomEvent<{ enabled: boolean }>).detail;
      if (typeof detail?.enabled === 'boolean') {
        setEnabled(detail.enabled);
      } else {
        setEnabled(getChartAnimationsEnabled());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === CHART_ANIMATIONS_KEY) {
        setEnabled(getChartAnimationsEnabled());
      }
    };
    window.addEventListener(CHART_ANIMATIONS_EVENT, onCustomChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHART_ANIMATIONS_EVENT, onCustomChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = useCallback((next: boolean) => {
    setChartAnimationsEnabled(next);
    setEnabled(next);
  }, []);

  return [enabled, update];
}
