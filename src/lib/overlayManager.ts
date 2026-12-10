import { isTauri } from './tauri';
import { invoke } from '@tauri-apps/api/core';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { listen } from '@tauri-apps/api/event';

export interface OverlayGameRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OverlaySystemState {
  active: boolean;
  editMode: boolean;
  gameFound: boolean;
  gameFocused: boolean;
  gamePaused: boolean;
  rect: OverlayGameRect | null;
}

const OVERLAY_SETTING_KEY = 'myhub_overlay_active';
const OVERLAY_EDIT_KEY = 'myhub_overlay_edit_mode';
const OVERLAY_TOGGLE_HOTKEY_KEY = 'myhub_overlay_toggle_hotkey';
export const DEFAULT_OVERLAY_TOGGLE_HOTKEY = 'Ctrl+Shift+H';

// Never persist test edit mode across app sessions
try {
  localStorage.removeItem(OVERLAY_EDIT_KEY);
  localStorage.removeItem('myhub_overlay_force_preview');
} catch {}

export const isOverlayActive = (): boolean => {
  return localStorage.getItem(OVERLAY_SETTING_KEY) === 'true';
};

export const isOverlayEditMode = (): boolean => {
  return localStorage.getItem(OVERLAY_EDIT_KEY) === 'true';
};

export const getOverlayToggleHotkey = (): string => {
  try {
    const saved = localStorage.getItem(OVERLAY_TOGGLE_HOTKEY_KEY);
    if (saved !== null) return saved;
  } catch {}
  return DEFAULT_OVERLAY_TOGGLE_HOTKEY;
};

export const setOverlayToggleHotkey = async (hotkey: string): Promise<void> => {
  if (isTauri()) {
    await invoke('set_overlay_toggle_hotkey', { hotkey });
  }
  try {
    localStorage.setItem(OVERLAY_TOGGLE_HOTKEY_KEY, hotkey);
  } catch {}
  window.dispatchEvent(new CustomEvent('overlay-toggle-hotkey-change', { detail: { hotkey } }));
};

export const setOverlayHotkeyRecording = async (recording: boolean): Promise<void> => {
  if (!isTauri()) return;
  try {
    await invoke('set_overlay_hotkey_recording', { recording });
  } catch {}
};

export const syncOverlayToggleHotkey = async (): Promise<void> => {
  if (!isTauri()) return;
  const hotkey = getOverlayToggleHotkey();
  try {
    await invoke('set_overlay_toggle_hotkey', { hotkey });
  } catch (err) {
    console.warn('[OverlayManager] Failed to sync toggle hotkey:', err);
  }
};

// Aliases for backwards compatibility
export const isOverlayPreviewing = isOverlayEditMode;

export const setOverlayActive = async (enabled: boolean): Promise<void> => {
  localStorage.setItem(OVERLAY_SETTING_KEY, enabled ? 'true' : 'false');
  if (!enabled) {
    localStorage.setItem(OVERLAY_EDIT_KEY, 'false');
    window.dispatchEvent(new CustomEvent('overlay-edit-mode-change', { detail: { editMode: false } }));
  }
  window.dispatchEvent(new CustomEvent('overlay-active-change', { detail: { enabled } }));

  if (!isTauri()) return;

  try {
    await invoke('set_overlay_active_state', { active: enabled });
  } catch (err) {
    console.error('[OverlayManager] Failed to set active state in Rust:', err);
  }

  try {
    const win = await WebviewWindow.getByLabel('overlay');
    if (!enabled && win) {
      await win.hide();
    }
  } catch (err) {
    console.warn('[OverlayManager] Window hide error:', err);
  }
};

export const setOverlayEditMode = async (editMode: boolean): Promise<void> => {
  localStorage.setItem(OVERLAY_EDIT_KEY, editMode ? 'true' : 'false');
  if (editMode) {
    localStorage.setItem(OVERLAY_SETTING_KEY, 'true');
    window.dispatchEvent(new CustomEvent('overlay-active-change', { detail: { enabled: true } }));
  }
  window.dispatchEvent(new CustomEvent('overlay-edit-mode-change', { detail: { editMode } }));

  if (!isTauri()) return;

  try {
    await invoke('set_overlay_edit_mode_state', { editMode, edit_mode: editMode });
  } catch (err) {
    console.error('[OverlayManager] Failed to set edit mode in Rust:', err);
  }
};

// Alias for backwards compatibility
export const setOverlayPreview = (force: boolean) => setOverlayEditMode(force);

export const getOverlaySystemState = async (): Promise<OverlaySystemState | null> => {
  if (!isTauri()) return null;
  try {
    return await invoke<OverlaySystemState>('get_overlay_system_state');
  } catch (err) {
    console.warn('[OverlayManager] Failed to get system state:', err);
    return null;
  }
};

// Global event listeners for Tauri native events (e.g. Esc / global hotkey pressed in Rust background task)
if (isTauri()) {
  syncOverlayToggleHotkey();

  listen<boolean>('overlay-edit-mode-changed', (event) => {
    const editMode = Boolean(event.payload);
    localStorage.setItem(OVERLAY_EDIT_KEY, editMode ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('overlay-edit-mode-change', { detail: { editMode } }));
  }).catch(() => {});

  listen<boolean>('overlay-active-changed', (event) => {
    const enabled = Boolean(event.payload);
    localStorage.setItem(OVERLAY_SETTING_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('overlay-active-change', { detail: { enabled } }));
  }).catch(() => {});
}
