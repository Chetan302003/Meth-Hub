use serde::Serialize;
use std::ffi::OsStr;
use std::iter::once;
use std::os::windows::ffi::OsStrExt;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{LazyLock, Mutex};
use tauri::{AppHandle, Emitter, Manager};

static OVERLAY_ACTIVE: AtomicBool = AtomicBool::new(false);
static OVERLAY_EDIT_MODE: AtomicBool = AtomicBool::new(false);
static HOTKEY_RECORDING: AtomicBool = AtomicBool::new(false);

#[derive(Clone, Debug, PartialEq, Eq)]
struct ParsedHotkey {
    ctrl: bool,
    shift: bool,
    alt: bool,
    vk: i32,
}

static TOGGLE_HOTKEY: LazyLock<Mutex<Option<ParsedHotkey>>> = LazyLock::new(|| {
    Mutex::new(Some(ParsedHotkey {
        ctrl: true,
        shift: true,
        alt: false,
        vk: 0x48, // 'H' -> default Ctrl+Shift+H
    }))
});

#[repr(C)]
#[derive(Default, Debug, Clone, Copy)]
pub struct RECT {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

#[repr(C)]
#[derive(Default, Debug, Clone, Copy)]
pub struct POINT {
    pub x: i32,
    pub y: i32,
}

#[cfg(target_os = "windows")]
extern "system" {
    fn GetForegroundWindow() -> isize;
    fn IsIconic(hwnd: isize) -> i32;
    fn GetClientRect(hwnd: isize, lp_rect: *mut RECT) -> i32;
    fn ClientToScreen(hwnd: isize, lp_point: *mut POINT) -> i32;
    fn GetWindowTextW(hwnd: isize, lp_string: *mut u16, n_max_count: i32) -> i32;
    fn FindWindowW(lp_class_name: *const u16, lp_window_name: *const u16) -> isize;
    fn GetAsyncKeyState(v_key: i32) -> i16;
    fn GetWindowThreadProcessId(hwnd: isize, lpdw_process_id: *mut u32) -> u32;
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GameRect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct OverlayState {
    pub active: bool,
    pub edit_mode: bool,
    pub game_found: bool,
    pub game_focused: bool,
    pub game_paused: bool,
    pub mp_launcher: Option<String>,
    pub rect: Option<GameRect>,
}

#[cfg(target_os = "windows")]
fn utf16_slice_to_lower(slice: &[u16]) -> String {
    let len = slice.iter().position(|&c| c == 0).unwrap_or(slice.len());
    String::from_utf16_lossy(&slice[..len]).to_lowercase()
}

pub fn detect_mp_launcher(hwnd: isize) -> Option<String> {
    #[cfg(target_os = "windows")]
    unsafe {
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::Diagnostics::ToolHelp::{
            CreateToolhelp32Snapshot, Module32FirstW, Module32NextW, Process32FirstW,
            Process32NextW, MODULEENTRY32W, PROCESSENTRY32W, TH32CS_SNAPMODULE,
            TH32CS_SNAPMODULE32, TH32CS_SNAPPROCESS,
        };

        // 1. Inspect DLL modules loaded inside the active game process
        if hwnd != 0 {
            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid != 0 {
                if let Ok(snap) =
                    CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid)
                {
                    let mut me = MODULEENTRY32W::default();
                    me.dwSize = std::mem::size_of::<MODULEENTRY32W>() as u32;
                    if Module32FirstW(snap, &mut me).is_ok() {
                        loop {
                            let mod_name = utf16_slice_to_lower(&me.szModule);
                            let mod_path = utf16_slice_to_lower(&me.szExePath);
                            if mod_name.contains("trucklinemp") || mod_path.contains("trucklinemp")
                            {
                                let _ = CloseHandle(snap);
                                return Some("TrucklineMP".to_string());
                            }
                            if mod_name.contains("truckersmp")
                                || mod_path.contains("truckersmp")
                                || mod_name.contains("core_ets2mp")
                                || mod_name.contains("core_atsmp")
                            {
                                let _ = CloseHandle(snap);
                                return Some("TruckersMP".to_string());
                            }
                            if Module32NextW(snap, &mut me).is_err() {
                                break;
                            }
                        }
                    }
                    let _ = CloseHandle(snap);
                }
            }

            // 2. Inspect game window title
            let mut buf = [0u16; 512];
            let len = GetWindowTextW(hwnd, buf.as_mut_ptr(), 512);
            if len > 0 {
                let title = String::from_utf16_lossy(&buf[..len as usize]).to_lowercase();
                if title.contains("trucklinemp") {
                    return Some("TrucklineMP".to_string());
                }
                if title.contains("truckersmp") || title.contains("multiplayer") {
                    return Some("TruckersMP".to_string());
                }
            }
        }

        // 3. Fallback: check running launcher processes
        if let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) {
            let mut pe = PROCESSENTRY32W::default();
            pe.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
            let mut has_tlmp = false;
            let mut has_tmp = false;

            if Process32FirstW(snap, &mut pe).is_ok() {
                loop {
                    let exe = utf16_slice_to_lower(&pe.szExeFile);
                    if exe.contains("trucklinemp") {
                        has_tlmp = true;
                    } else if exe.contains("truckersmp") {
                        has_tmp = true;
                    }
                    if Process32NextW(snap, &mut pe).is_err() {
                        break;
                    }
                }
            }
            let _ = CloseHandle(snap);

            if has_tlmp && !has_tmp {
                return Some("TrucklineMP".to_string());
            }
            if has_tmp && !has_tlmp {
                return Some("TruckersMP".to_string());
            }
        }
    }
    None
}

#[tauri::command]
pub fn get_mp_launcher() -> Option<String> {
    let hwnd = find_game_window();
    detect_mp_launcher(hwnd)
}

fn to_wide(s: &str) -> Vec<u16> {
    OsStr::new(s).encode_wide().chain(once(0)).collect()
}

pub fn find_game_window() -> isize {
    #[cfg(target_os = "windows")]
    unsafe {
        // 1. Try finding by SCS Prism3D class name (ETS2 & ATS use Prism3D engine)
        let prism_class = to_wide("Prism3D");
        let hwnd = FindWindowW(prism_class.as_ptr(), std::ptr::null());
        if hwnd != 0 {
            return hwnd;
        }

        // 2. Check foreground window title
        let fg = GetForegroundWindow();
        if fg != 0 {
            let mut buf = [0u16; 512];
            let len = GetWindowTextW(fg, buf.as_mut_ptr(), 512);
            if len > 0 {
                let title = String::from_utf16_lossy(&buf[..len as usize]).to_lowercase();
                if title.contains("euro truck simulator")
                    || title.contains("american truck simulator")
                    || title.contains("truckersmp")
                    || title.contains("trucklinemp")
                {
                    return fg;
                }
            }
        }
    }
    0
}

pub fn get_game_client_rect(hwnd: isize) -> Option<GameRect> {
    #[cfg(target_os = "windows")]
    unsafe {
        if hwnd == 0 || IsIconic(hwnd) != 0 {
            return None;
        }

        let mut client_rect = RECT::default();
        if GetClientRect(hwnd, &mut client_rect) == 0 {
            return None;
        }

        let mut pt = POINT {
            x: client_rect.left,
            y: client_rect.top,
        };
        if ClientToScreen(hwnd, &mut pt) == 0 {
            return None;
        }

        let width = client_rect.right - client_rect.left;
        let height = client_rect.bottom - client_rect.top;

        if width <= 0 || height <= 0 {
            return None;
        }

        Some(GameRect {
            x: pt.x,
            y: pt.y,
            width,
            height,
        })
    }
    #[cfg(not(target_os = "windows"))]
    None
}

pub fn is_foreground(hwnd: isize) -> bool {
    #[cfg(target_os = "windows")]
    unsafe {
        if hwnd == 0 {
            return false;
        }
        GetForegroundWindow() == hwnd
    }
    #[cfg(not(target_os = "windows"))]
    true
}

#[tauri::command]
pub fn set_overlay_active_state(app: AppHandle, active: bool) {
    OVERLAY_ACTIVE.store(active, Ordering::SeqCst);
    if !active {
        OVERLAY_EDIT_MODE.store(false, Ordering::SeqCst);
        let _ = app.emit("overlay-edit-mode-changed", false);
    }
    let _ = app.emit("overlay-active-changed", active);
}

#[tauri::command]
#[allow(non_snake_case)]
pub fn set_overlay_edit_mode_state(
    app: AppHandle,
    edit_mode: Option<bool>,
    editMode: Option<bool>,
) {
    let mode = edit_mode.or(editMode).unwrap_or(false);
    OVERLAY_EDIT_MODE.store(mode, Ordering::SeqCst);
    if mode {
        OVERLAY_ACTIVE.store(true, Ordering::SeqCst);
        let _ = app.emit("overlay-active-changed", true);
    }
    let _ = app.emit("overlay-edit-mode-changed", mode);
}

fn is_function_or_nav_vk(vk: i32) -> bool {
    (0x70..=0x7B).contains(&vk) // F1-F12
        || matches!(vk, 0x21..=0x24 | 0x2D | 0x2E) // PgUp, PgDn, End, Home, Ins, Del
}

fn token_to_vk(token: &str) -> Option<i32> {
    let upper = token.trim().to_ascii_uppercase();
    if upper.len() == 1 {
        let b = upper.as_bytes()[0];
        if b.is_ascii_uppercase() || b.is_ascii_digit() {
            return Some(b as i32);
        }
    }

    if let Some(rest) = upper.strip_prefix('F') {
        if let Ok(num) = rest.parse::<i32>() {
            if (1..=12).contains(&num) {
                return Some(0x70 + (num - 1));
            }
        }
    }

    if let Some(rest) = upper.strip_prefix("NUMPAD") {
        if let Ok(num) = rest.parse::<i32>() {
            if (0..=9).contains(&num) {
                return Some(0x60 + num);
            }
        }
    }

    match upper.as_str() {
        "INSERT" | "INS" => Some(0x2D),
        "DELETE" | "DEL" => Some(0x2E),
        "HOME" => Some(0x24),
        "END" => Some(0x23),
        "PAGEUP" | "PGUP" => Some(0x21),
        "PAGEDOWN" | "PGDN" => Some(0x22),
        "SPACE" => Some(0x20),
        "TAB" => Some(0x09),
        "`" | "BACKQUOTE" | "TILDE" => Some(0xC0),
        "-" | "MINUS" => Some(0xBD),
        "=" | "EQUAL" => Some(0xBB),
        "[" | "BRACKETLEFT" => Some(0xDB),
        "]" | "BRACKETRIGHT" => Some(0xDD),
        "\\" | "BACKSLASH" => Some(0xDC),
        ";" | "SEMICOLON" => Some(0xBA),
        "'" | "QUOTE" => Some(0xDE),
        "," | "COMMA" => Some(0xBC),
        "." | "PERIOD" => Some(0xBE),
        "/" | "SLASH" => Some(0xBF),
        _ => None,
    }
}

fn parse_hotkey(spec: &str) -> Result<Option<ParsedHotkey>, String> {
    let trimmed = spec.trim();
    if trimmed.is_empty()
        || trimmed.eq_ignore_ascii_case("none")
        || trimmed.eq_ignore_ascii_case("disabled")
    {
        return Ok(None);
    }

    let mut ctrl = false;
    let mut shift = false;
    let mut alt = false;
    let mut vk: Option<i32> = None;

    for part in trimmed.split('+') {
        let tok = part.trim();
        if tok.is_empty() {
            continue;
        }
        if tok.eq_ignore_ascii_case("ctrl") || tok.eq_ignore_ascii_case("control") {
            ctrl = true;
        } else if tok.eq_ignore_ascii_case("shift") {
            shift = true;
        } else if tok.eq_ignore_ascii_case("alt") {
            alt = true;
        } else if tok.eq_ignore_ascii_case("esc") || tok.eq_ignore_ascii_case("escape") {
            return Err("Escape is reserved for exiting HUD Edit Mode".to_string());
        } else if let Some(code) = token_to_vk(tok) {
            if vk.is_some() {
                return Err("Only one non-modifier key is allowed in a hotkey".to_string());
            }
            vk = Some(code);
        } else {
            return Err(format!("Unsupported key: {}", tok));
        }
    }

    let key_code = vk.ok_or_else(|| "Hotkey must include a key".to_string())?;
    if !ctrl && !shift && !alt && !is_function_or_nav_vk(key_code) {
        return Err("Include Ctrl, Shift, or Alt (or use a Function key like F9)".to_string());
    }
    if ctrl && shift && !alt && key_code == 0x4F {
        return Err("Ctrl+Shift+O is reserved for exiting HUD Edit Mode".to_string());
    }

    Ok(Some(ParsedHotkey {
        ctrl,
        shift,
        alt,
        vk: key_code,
    }))
}

#[cfg(target_os = "windows")]
unsafe fn is_vk_down(vk: i32) -> bool {
    (GetAsyncKeyState(vk) as u16 & 0x8000) != 0
}

#[tauri::command]
pub fn set_overlay_toggle_hotkey(hotkey: String) -> Result<(), String> {
    let parsed = parse_hotkey(&hotkey)?;
    if let Ok(mut guard) = TOGGLE_HOTKEY.lock() {
        *guard = parsed;
    }
    Ok(())
}

#[tauri::command]
pub fn set_overlay_hotkey_recording(recording: bool) {
    HOTKEY_RECORDING.store(recording, Ordering::SeqCst);
}

#[tauri::command]
pub fn get_overlay_system_state() -> OverlayState {
    let hwnd = find_game_window();
    let rect = if hwnd != 0 {
        get_game_client_rect(hwnd)
    } else {
        None
    };

    OverlayState {
        active: OVERLAY_ACTIVE.load(Ordering::SeqCst),
        edit_mode: OVERLAY_EDIT_MODE.load(Ordering::SeqCst),
        game_found: hwnd != 0,
        game_focused: is_foreground(hwnd),
        game_paused: crate::telemetry::is_game_paused(),
        mp_launcher: detect_mp_launcher(hwnd),
        rect,
    }
}

pub fn start_overlay_sync_task(app: AppHandle) {
    tokio::spawn(async move {
        let mut last_rect: Option<GameRect> = None;
        let mut last_visible: Option<bool> = None;
        let mut last_edit_mode: Option<bool> = None;
        let mut was_toggle_hotkey_down = false;
        let mut tick_counter: u8 = 0;

        loop {
            tokio::time::sleep(tokio::time::Duration::from_millis(50)).await;

            let mut active = OVERLAY_ACTIVE.load(Ordering::SeqCst);
            let mut edit_mode = OVERLAY_EDIT_MODE.load(Ordering::SeqCst);
            let mut force_window_sync = false;

            // Global hotkey checks (50ms polling avoids missed quick taps)
            #[cfg(target_os = "windows")]
            unsafe {
                let ctrl_pressed = is_vk_down(0x11);  // VK_CONTROL
                let shift_pressed = is_vk_down(0x10); // VK_SHIFT
                let alt_pressed = is_vk_down(0x12);   // VK_MENU (Alt)

                if edit_mode {
                    let esc_pressed = is_vk_down(0x1B); // VK_ESCAPE
                    let o_pressed = is_vk_down(0x4F);   // 'O'
                    if esc_pressed || (ctrl_pressed && shift_pressed && o_pressed) {
                        OVERLAY_EDIT_MODE.store(false, Ordering::SeqCst);
                        let _ = app.emit("overlay-edit-mode-changed", false);
                        edit_mode = false;
                        force_window_sync = true;
                    }
                }

                if !HOTKEY_RECORDING.load(Ordering::SeqCst) {
                    let toggle_hk = TOGGLE_HOTKEY.lock().ok().and_then(|g| g.clone());
                    if let Some(hk) = toggle_hk {
                        let combo_down = ctrl_pressed == hk.ctrl
                            && shift_pressed == hk.shift
                            && alt_pressed == hk.alt
                            && is_vk_down(hk.vk);

                        if combo_down && !was_toggle_hotkey_down {
                            let next_active = !active;
                            OVERLAY_ACTIVE.store(next_active, Ordering::SeqCst);
                            active = next_active;
                            if !next_active && edit_mode {
                                OVERLAY_EDIT_MODE.store(false, Ordering::SeqCst);
                                let _ = app.emit("overlay-edit-mode-changed", false);
                                edit_mode = false;
                            }
                            let _ = app.emit("overlay-active-changed", next_active);
                            force_window_sync = true;
                        }
                        was_toggle_hotkey_down = combo_down;
                    } else {
                        was_toggle_hotkey_down = false;
                    }
                } else {
                    was_toggle_hotkey_down = false;
                }
            }

            tick_counter = tick_counter.wrapping_add(1);
            if !force_window_sync && tick_counter % 4 != 0 {
                continue;
            }

            let Some(win) = app.get_webview_window("overlay") else {
                continue;
            };

            // Master switch OFF and not in edit mode: completely hide window
            if !active && !edit_mode {
                if last_visible != Some(false) {
                    let _ = win.hide();
                    last_visible = Some(false);
                    last_rect = None;
                }
                continue;
            }

            let hwnd = find_game_window();
            let game_focused = is_foreground(hwnd);
            let rect_opt = if hwnd != 0 {
                get_game_client_rect(hwnd)
            } else {
                None
            };
            let is_paused = crate::telemetry::is_game_paused();

            if edit_mode {
                // In edit mode: interactive, mouse click-through OFF, window visible!
                if last_edit_mode != Some(true) {
                    let _ = win.set_ignore_cursor_events(false);
                    let _ = win.set_always_on_top(true);
                    let _ = win.show();
                    let _ = win.set_focus();
                    last_edit_mode = Some(true);
                    last_visible = Some(true);

                    // If no game window running, maximize so user can use full screen to position
                    if rect_opt.is_none() {
                        let _ = win.maximize();
                    }
                }

                // If game window is found, snap overlay to exact game window size
                if let Some(rect) = &rect_opt {
                    let changed = match &last_rect {
                        Some(lr) => {
                            lr.x != rect.x
                                || lr.y != rect.y
                                || lr.width != rect.width
                                || lr.height != rect.height
                        }
                        None => true,
                    };
                    if changed {
                        let _ = win.unmaximize();
                        let _ = win.set_position(tauri::Position::Physical(
                            tauri::PhysicalPosition {
                                x: rect.x,
                                y: rect.y,
                            },
                        ));
                        let _ = win.set_size(tauri::Size::Physical(tauri::PhysicalSize {
                            width: rect.width as u32,
                            height: rect.height as u32,
                        }));
                        last_rect = Some(rect.clone());
                    }
                }
                continue;
            }

            // Exited edit mode -> restore click-through immediately
            if last_edit_mode == Some(true) {
                let _ = win.set_ignore_cursor_events(true);
                last_edit_mode = Some(false);
            }

            // Normal live overlay mode:
            // 1. Must have a game window
            // 2. Must be the foreground window (not Alt-Tabbed to Chrome, Discord, etc.)
            // 3. Must not be minimized
            // 4. Game must not be paused
            let should_show = hwnd != 0 && game_focused && !is_paused && rect_opt.is_some();

            if should_show {
                if let Some(rect) = &rect_opt {
                    let changed = match &last_rect {
                        Some(lr) => {
                            lr.x != rect.x
                                || lr.y != rect.y
                                || lr.width != rect.width
                                || lr.height != rect.height
                        }
                        None => true,
                    };
                    if changed {
                        let _ = win.unmaximize();
                        let _ = win.set_position(tauri::Position::Physical(
                            tauri::PhysicalPosition {
                                x: rect.x,
                                y: rect.y,
                            },
                        ));
                        let _ = win.set_size(tauri::Size::Physical(tauri::PhysicalSize {
                            width: rect.width as u32,
                            height: rect.height as u32,
                        }));
                        last_rect = Some(rect.clone());
                    }
                }

                if last_visible != Some(true) {
                    let _ = win.set_ignore_cursor_events(true);
                    let _ = win.set_always_on_top(true);
                    let _ = win.show();
                    last_visible = Some(true);
                } else {
                    // Re-assert topmost while game is focused so the game window cannot cover the overlay
                    let _ = win.set_always_on_top(true);
                }
            } else {
                if last_visible != Some(false) {
                    let _ = win.hide();
                    last_visible = Some(false);
                    last_rect = None; // Reset so snapping re-runs when foreground returns
                }
            }
        }
    });
}
