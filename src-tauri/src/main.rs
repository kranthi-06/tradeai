use serde::Serialize;
use serde_json::{json, Value};
use std::{
    env,
    fs::{self, OpenOptions},
    io::{BufRead, BufReader, Read, Write},
    net::{SocketAddr, TcpStream},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{
    AppHandle, Emitter, Manager, Position, Size, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, Window,
};
use tauri_plugin_deep_link::DeepLinkExt;

const PROTOCOL: &str = "neurotrade";
const BACKEND_HOST: &str = "127.0.0.1";
const BACKEND_PORT: u16 = 8000;
const OVERLAY_COMPACT_WIDTH: f64 = 390.0;
const OVERLAY_COMPACT_HEIGHT: f64 = 246.0;
const OVERLAY_EXPANDED_WIDTH: f64 = 410.0;
const OVERLAY_EXPANDED_HEIGHT: f64 = 720.0;
const BACKEND_HEALTH_INTERVAL: Duration = Duration::from_secs(15);
const BACKEND_RESTART_LIMIT: usize = 3;
const BACKEND_RESTART_WINDOW: Duration = Duration::from_secs(60);

#[derive(Default)]
struct DesktopState {
    backend: Mutex<Option<Child>>,
    backend_restarts: Mutex<Vec<Instant>>,
    click_through: AtomicBool,
    overlay_compact: AtomicBool,
    health_monitor_running: AtomicBool,
    shutting_down: AtomicBool,
}

impl Drop for DesktopState {
    fn drop(&mut self) {
        if let Ok(mut backend) = self.backend.lock() {
            if let Some(child) = backend.as_mut() {
                let _ = child.kill();
            }
            *backend = None;
        }
    }
}

#[derive(Serialize)]
struct RuntimeStatus {
    desktop: bool,
    runtime: &'static str,
    backend_url: String,
    backend_running: bool,
    click_through: bool,
    overlay_compact: bool,
    performance_modes: Vec<&'static str>,
}

fn main() {
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if has_overlay_launch_request(argv.iter().map(String::as_str)) {
                request_overlay_launch(app.clone(), false);
            } else {
                focus_main_window(app);
            }
        }));
    }

    builder
        .plugin(tauri_plugin_deep_link::init())
        .manage(DesktopState {
            overlay_compact: AtomicBool::new(true),
            ..DesktopState::default()
        })
        .invoke_handler(tauri::generate_handler![
            window_minimize,
            window_close,
            window_open_overlay,
            window_toggle_always_on_top,
            window_set_click_through,
            window_set_overlay_compact,
            window_get_runtime_status,
            window_start_drag,
            performance_get_snapshot,
            vision_start_live_reading,
            vision_stop_live_reading,
        ])
        .setup(|app| {
            emit_startup_phase(app.handle(), "shell");
            setup_deep_links(app)?;

            if has_overlay_launch_request(env::args().map(|arg| arg)) {
                if let Some(main) = app.get_webview_window("main") {
                    let _ = main.hide();
                }
                request_overlay_launch(app.handle().clone(), false);
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::CloseRequested { .. }) {
                if window.label() == "overlay" {
                    let state = window.app_handle().state::<DesktopState>();
                    state.click_through.store(false, Ordering::Relaxed);
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building Tauri application")
        .run(|app, event| {
            if matches!(event, tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit) {
                let state = app.state::<DesktopState>();
                state.shutting_down.store(true, Ordering::Relaxed);
                stop_backend(app);
            }
        });
}

fn setup_deep_links(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let handle = app.handle().clone();

    if let Ok(Some(urls)) = app.deep_link().get_current() {
        if urls.iter().any(|url| is_overlay_protocol_url(url.as_str())) {
            request_overlay_launch(handle.clone(), false);
        }
    }

    app.deep_link().on_open_url(move |event| {
        if event.urls().iter().any(|url| is_overlay_protocol_url(url.as_str())) {
            request_overlay_launch(handle.clone(), false);
        }
    });

    Ok(())
}

fn request_overlay_launch(app: AppHandle, wait_for_vision: bool) {
    tauri::async_runtime::spawn(async move {
        let result = if wait_for_vision {
            open_overlay_and_start_vision(&app)
        } else {
            open_overlay_and_boot(&app)
        };

        if let Err(error) = result {
            write_runtime_log(&app, &format!("[runtime] overlay launch failed: {error}"));
        }
    });
}

fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn has_overlay_launch_request<I, S>(args: I) -> bool
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    args.into_iter().any(|arg| {
        let value = arg.as_ref();
        value == "--overlay" || is_overlay_protocol_url(value)
    })
}

fn is_overlay_protocol_url(value: &str) -> bool {
    let lower = value.trim().to_ascii_lowercase();
    if !lower.starts_with(&format!("{PROTOCOL}:")) {
        return false;
    }
    lower.contains("overlay")
}

#[tauri::command]
async fn window_minimize(window: Window) -> Result<(), String> {
    window.minimize().map_err(to_string)
}

#[tauri::command]
async fn window_close(window: Window) -> Result<(), String> {
    window.close().map_err(to_string)
}

#[tauri::command]
async fn window_open_overlay(app: AppHandle) -> Result<bool, String> {
    open_overlay_and_boot(&app)?;
    Ok(true)
}

#[tauri::command]
async fn window_toggle_always_on_top(window: Window) -> Result<bool, String> {
    let next = !window.is_always_on_top().unwrap_or(true);
    window.set_always_on_top(next).map_err(to_string)?;
    Ok(next)
}

#[tauri::command]
async fn window_set_click_through(window: Window, enabled: bool) -> Result<bool, String> {
    let state = window.app_handle().state::<DesktopState>();
    state.click_through.store(enabled, Ordering::Relaxed);
    window.set_ignore_cursor_events(enabled).map_err(to_string)?;
    Ok(enabled)
}

#[tauri::command]
async fn window_set_overlay_compact(app: AppHandle, compact: bool) -> Result<bool, String> {
    let state = app.state::<DesktopState>();
    state.overlay_compact.store(compact, Ordering::Relaxed);

    if let Some(window) = app.get_webview_window("overlay") {
        resize_overlay_window(&window, compact)?;
    }

    Ok(true)
}

#[tauri::command]
async fn window_get_runtime_status(app: AppHandle) -> Result<RuntimeStatus, String> {
    let state = app.state::<DesktopState>();
    Ok(RuntimeStatus {
        desktop: true,
        runtime: "tauri",
        backend_url: backend_url(),
        backend_running: backend_running(&app),
        click_through: state.click_through.load(Ordering::Relaxed),
        overlay_compact: state.overlay_compact.load(Ordering::Relaxed),
        performance_modes: vec!["ultra", "balanced", "intelligence"],
    })
}

#[tauri::command]
async fn window_start_drag(window: Window) -> Result<(), String> {
    emit_window_drag_state(&window, true);
    let result = window.start_dragging().map_err(to_string);
    let end_window = window.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(180));
        emit_window_drag_state(&end_window, false);
    });
    result
}

#[tauri::command]
async fn performance_get_snapshot() -> Result<Value, String> {
    Ok(json!({
        "runtime": "tauri",
        "rendererPid": null,
        "rendererMemoryMB": null,
        "mainMemoryMB": null,
        "renderer": { "workingSetMB": null, "privateMB": null },
        "main": { "workingSetMB": null, "privateMB": null },
        "processCount": 1
    }))
}

#[tauri::command]
async fn vision_start_live_reading(app: AppHandle) -> Result<Value, String> {
    open_overlay_and_start_vision(&app)
}

#[tauri::command]
async fn vision_stop_live_reading(app: AppHandle) -> Result<Value, String> {
    let status = backend_request_json("/api/v1/vision/stop", "POST", None, 10_000)?;
    broadcast_reading_state(&app, false, Some(status.clone()));
    Ok(status)
}

fn open_overlay_and_boot(app: &AppHandle) -> Result<(), String> {
    emit_startup_phase(app, "overlay");
    create_or_show_overlay_window(app)?;
    emit_startup_phase(app, "backend");
    start_backend(app)?;
    start_health_monitor(app.clone());
    emit_startup_phase(app, "vision");

    let handle = app.clone();
    thread::spawn(move || {
        if let Err(error) = start_live_vision_reading_sync(&handle) {
            write_runtime_log(&handle, &format!("[vision] background start failed: {error}"));
        }
    });

    Ok(())
}

fn open_overlay_and_start_vision(app: &AppHandle) -> Result<Value, String> {
    emit_startup_phase(app, "overlay");
    create_or_show_overlay_window(app)?;
    emit_startup_phase(app, "backend");
    start_backend(app)?;
    start_health_monitor(app.clone());
    emit_startup_phase(app, "vision");
    start_live_vision_reading_sync(app)
}

fn create_or_show_overlay_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    if let Some(window) = app.get_webview_window("overlay") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_always_on_top(true);
        return Ok(window);
    }

    let state = app.state::<DesktopState>();
    let compact = state.overlay_compact.load(Ordering::Relaxed);
    let (width, height) = overlay_bounds(compact);
    let (x, y) = initial_overlay_position(app, width, height);

    let window = WebviewWindowBuilder::new(
        app,
        "overlay",
        WebviewUrl::App("index.html?overlay=1".into()),
    )
    .title("Ghost Vision AI - Trading Overlay")
    .inner_size(width, height)
    .min_inner_size(340.0, 150.0)
    .max_inner_size(460.0, 760.0)
    .position(x, y)
    .decorations(false)
    .transparent(true)
    .resizable(false)
    .always_on_top(true)
    .skip_taskbar(false)
    .shadow(false)
    .focused(false)
    .visible(false)
    .content_protected(true)
    .accept_first_mouse(true)
    .disable_drag_drop_handler()
    .zoom_hotkeys_enabled(false)
    .build()
    .map_err(to_string)?;

    let _ = window.set_always_on_top(true);
    let _ = window.show();
    Ok(window)
}

fn initial_overlay_position(app: &AppHandle, width: f64, _height: f64) -> (f64, f64) {
    if let Ok(Some(monitor)) = app.primary_monitor() {
        let scale = monitor.scale_factor().max(1.0);
        let area = monitor.work_area();
        let left = area.position.x as f64 / scale;
        let top = area.position.y as f64 / scale;
        let work_width = area.size.width as f64 / scale;
        let x = (left + work_width - width - 24.0).max(left + 24.0);
        return (x, top + 40.0);
    }

    (960.0, 40.0)
}

fn resize_overlay_window(window: &WebviewWindow, compact: bool) -> Result<(), String> {
    let (width, height) = overlay_bounds(compact);
    window
        .set_size(Size::Logical(tauri::LogicalSize::new(width, height)))
        .map_err(to_string)
}

fn overlay_bounds(compact: bool) -> (f64, f64) {
    if compact {
        (OVERLAY_COMPACT_WIDTH, OVERLAY_COMPACT_HEIGHT)
    } else {
        (OVERLAY_EXPANDED_WIDTH, OVERLAY_EXPANDED_HEIGHT)
    }
}

fn start_live_vision_reading_sync(app: &AppHandle) -> Result<Value, String> {
    if !ensure_backend_ready(app, Duration::from_secs(90)) {
        return Err("Backend did not become ready within 90 seconds".into());
    }
    emit_startup_phase(app, "backend-ready");

    if let Ok(status) = backend_request_json("/api/v1/vision/status", "GET", None, 10_000) {
        if json_bool(&status, "active") || json_bool(&status, "streaming") {
            broadcast_reading_state(app, true, Some(status.clone()));
            emit_startup_phase(app, "ready");
            return Ok(status);
        }
    }

    let performance_mode =
        env::var("NEUROTRADE_PERFORMANCE_MODE").unwrap_or_else(|_| "balanced".into());
    let strategy_mode = env::var("NEUROTRADE_STRATEGY_MODE").unwrap_or_else(|_| "scalping".into());
    let payload = json!({
        "mode": "active_window",
        "monitor": 1,
        "stream_interval_seconds": 0.2,
        "ocr_interval_frames": 3,
        "yolo_interval_frames": 4,
        "performance_mode": performance_mode,
        "adaptive_frame_skip": true,
        "idle_mode_enabled": true,
        "strategy_mode": strategy_mode
    });
    let status = backend_request_json("/api/v1/vision/start", "POST", Some(payload), 10_000)?;
    broadcast_reading_state(app, true, Some(status.clone()));
    emit_startup_phase(app, "ready");
    Ok(status)
}

fn broadcast_reading_state(app: &AppHandle, is_reading: bool, status: Option<Value>) {
    let payload = json!({ "isReading": is_reading, "status": status });
    let _ = app.emit("vision:reading-state", payload);
}

fn emit_startup_phase(app: &AppHandle, phase: &'static str) {
    let _ = app.emit(
        "runtime:startup-phase",
        json!({ "phase": phase, "at": timestamp_seconds() }),
    );
}

fn emit_runtime_recovery(app: &AppHandle, reason: &'static str, tier: u8) {
    let _ = app.emit(
        "runtime:recovery",
        json!({ "reason": reason, "tier": tier, "at": timestamp_seconds() }),
    );
}

fn emit_window_drag_state(window: &Window, active: bool) {
    let _ = window.emit(
        "window:drag-state",
        json!({ "active": active, "at": timestamp_seconds() }),
    );
}

fn start_backend(app: &AppHandle) -> Result<(), String> {
    if env::var("NEUROTRADE_SKIP_BACKEND").ok().as_deref() == Some("1") {
        return Ok(());
    }

    if backend_running(app) {
        return Ok(());
    }

    let backend_root = resolve_backend_root(app);
    if !backend_root.exists() {
        return Err(format!(
            "Backend directory not found: {}",
            backend_root.display()
        ));
    }

    let python = resolve_python_executable(app, &backend_root)
        .ok_or_else(|| "No Python runtime found for backend launch".to_string())?;

    let mut args: Vec<String> = if executable_name(&python).eq_ignore_ascii_case("py.exe") {
        vec!["-3".into()]
    } else {
        Vec::new()
    };
    args.extend([
        "-m".into(),
        "uvicorn".into(),
        "app.main:app".into(),
        "--host".into(),
        BACKEND_HOST.into(),
        "--port".into(),
        BACKEND_PORT.to_string(),
    ]);

    let mut command = Command::new(&python);
    command
        .args(&args)
        .current_dir(&backend_root)
        .env("PYTHONPATH", &backend_root)
        .env("YOLO_MODEL_PATH", resolve_model_path(app).unwrap_or_default())
        .env("NEUROTRADE_DESKTOP", "1")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .stdin(Stdio::null());

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }

    let mut child = command.spawn().map_err(to_string)?;
    write_runtime_log(
        app,
        &format!(
            "[vision-backend] spawned {} {} cwd={}",
            python.display(),
            args.join(" "),
            backend_root.display()
        ),
    );

    if let Some(stdout) = child.stdout.take() {
        pump_backend_log(app.clone(), "stdout", stdout);
    }
    if let Some(stderr) = child.stderr.take() {
        pump_backend_log(app.clone(), "stderr", stderr);
    }

    let state = app.state::<DesktopState>();
    let mut backend = state.backend.lock().map_err(|error| error.to_string())?;
    *backend = Some(child);
    Ok(())
}

fn stop_backend(app: &AppHandle) {
    let state = app.state::<DesktopState>();
    if let Ok(mut backend) = state.backend.lock() {
        if let Some(mut child) = backend.take() {
            let _ = child.kill();
            let _ = child.wait();
            write_runtime_log(app, "[vision-backend] stopped");
        }
    }
}

fn backend_running(app: &AppHandle) -> bool {
    let state = app.state::<DesktopState>();
    let Ok(mut backend) = state.backend.lock() else {
        return false;
    };

    match backend.as_mut() {
        Some(child) => match child.try_wait() {
            Ok(Some(status)) => {
                write_runtime_log(app, &format!("[vision-backend] exited {status}"));
                *backend = None;
                false
            }
            Ok(None) => true,
            Err(error) => {
                write_runtime_log(
                    app,
                    &format!("[vision-backend] status check failed: {error}"),
                );
                false
            }
        },
        None => false,
    }
}

fn start_health_monitor(app: AppHandle) {
    let state = app.state::<DesktopState>();
    if state
        .health_monitor_running
        .swap(true, Ordering::SeqCst)
    {
        return;
    }

    thread::spawn(move || {
        let mut failures = 0usize;

        loop {
            thread::sleep(BACKEND_HEALTH_INTERVAL);

            let state = app.state::<DesktopState>();
            if state.shutting_down.load(Ordering::Relaxed) {
                state.health_monitor_running.store(false, Ordering::SeqCst);
                break;
            }
            if app.get_webview_window("overlay").is_none() {
                state.health_monitor_running.store(false, Ordering::SeqCst);
                break;
            }

            match backend_request_json("/api/v1/live", "GET", None, 4_000) {
                Ok(_) => failures = 0,
                Err(error) => {
                    failures += 1;
                    write_runtime_log(
                        &app,
                        &format!("[health] backend liveness failed {failures}: {error}"),
                    );

                    if failures >= 3 {
                        failures = 0;
                        restart_backend_if_allowed(&app);
                    }
                }
            }
        }
    });
}

fn restart_backend_if_allowed(app: &AppHandle) {
    let state = app.state::<DesktopState>();
    let Ok(mut restarts) = state.backend_restarts.lock() else {
        return;
    };

    let now = Instant::now();
    restarts.retain(|stamp| now.duration_since(*stamp) < BACKEND_RESTART_WINDOW);
    if restarts.len() >= BACKEND_RESTART_LIMIT {
        write_runtime_log(app, "[vision-backend] restart limit reached");
        emit_runtime_recovery(app, "backend-restart-limit", 2);
        return;
    }

    restarts.push(now);
    drop(restarts);

    stop_backend(app);
    emit_runtime_recovery(app, "backend-restart", 1);
    if let Err(error) = start_backend(app) {
        write_runtime_log(app, &format!("[vision-backend] restart failed: {error}"));
        emit_runtime_recovery(app, "backend-restart-failed", 2);
    }
}

fn ensure_backend_ready(app: &AppHandle, timeout: Duration) -> bool {
    if start_backend(app).is_err() {
        return false;
    }

    let deadline = Instant::now() + timeout;
    while Instant::now() < deadline {
        if backend_request_json("/api/v1/live", "GET", None, 2_000).is_ok() {
            return true;
        }
        thread::sleep(Duration::from_millis(500));
    }

    false
}

fn backend_request_json(
    path: &str,
    method: &str,
    body: Option<Value>,
    timeout_ms: u64,
) -> Result<Value, String> {
    let timeout = Duration::from_millis(timeout_ms);
    let address = SocketAddr::from(([127, 0, 0, 1], BACKEND_PORT));
    let mut stream = TcpStream::connect_timeout(&address, timeout).map_err(to_string)?;
    stream.set_read_timeout(Some(timeout)).map_err(to_string)?;
    stream.set_write_timeout(Some(timeout)).map_err(to_string)?;

    let body_text = body.map(|value| value.to_string()).unwrap_or_default();
    let request = format!(
        "{method} {path} HTTP/1.1\r\nHost: {BACKEND_HOST}:{BACKEND_PORT}\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{}",
        body_text.len(),
        body_text
    );

    stream.write_all(request.as_bytes()).map_err(to_string)?;
    let mut response = String::new();
    stream.read_to_string(&mut response).map_err(to_string)?;

    let (headers, response_body) = response
        .split_once("\r\n\r\n")
        .ok_or_else(|| "Malformed backend response".to_string())?;
    let status = headers.lines().next().unwrap_or_default();
    if !status.contains(" 2") {
        return Err(format!("Backend request failed: {status}"));
    }

    if response_body.trim().is_empty() {
        return Ok(json!({}));
    }

    serde_json::from_str(response_body).map_err(to_string)
}

fn resolve_backend_root(app: &AppHandle) -> PathBuf {
    if let Ok(resource_dir) = app.path().resource_dir() {
        let packaged = resource_dir.join("backend");
        if packaged.exists() {
            return packaged;
        }
    }

    repo_root().join("backend")
}

fn repo_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .map(Path::to_path_buf)
        .unwrap_or_else(|| PathBuf::from("."))
}

fn resolve_model_path(app: &AppHandle) -> Option<String> {
    let mut candidates = Vec::new();
    if let Ok(value) = env::var("YOLO_MODEL_PATH") {
        if !value.trim().is_empty() {
            candidates.push(PathBuf::from(value));
        }
    }
    if let Ok(resource_dir) = app.path().resource_dir() {
        candidates.push(resource_dir.join("best.pt"));
        candidates.push(resource_dir.join("backend").join("best.pt"));
    }
    let root = repo_root();
    candidates.push(root.join("best.pt"));
    candidates.push(
        root.join("vision")
            .join("models")
            .join("candlestick_yolov8_best.pt"),
    );

    candidates
        .into_iter()
        .find(|path| path.exists())
        .map(|path| path.to_string_lossy().to_string())
}

fn resolve_python_executable(app: &AppHandle, backend_root: &Path) -> Option<PathBuf> {
    let mut candidates = Vec::new();

    if let Ok(value) = env::var("NEUROTRADE_PYTHON") {
        if !value.trim().is_empty() {
            candidates.push(PathBuf::from(value));
        }
    }

    #[cfg(windows)]
    {
        candidates.push(backend_root.join("venv").join("Scripts").join("python.exe"));
        if let Ok(resource_dir) = app.path().resource_dir() {
            candidates.push(resource_dir.join("python").join("python.exe"));
        }
        candidates.push(repo_root().join(".venv").join("Scripts").join("python.exe"));
        candidates.push(PathBuf::from("python"));
        candidates.push(PathBuf::from("py.exe"));
    }

    #[cfg(not(windows))]
    {
        candidates.push(backend_root.join("venv").join("bin").join("python"));
        candidates.push(repo_root().join(".venv").join("bin").join("python"));
        candidates.push(PathBuf::from("python3"));
        candidates.push(PathBuf::from("python"));
    }

    candidates.into_iter().find(|candidate| {
        let text = candidate.to_string_lossy();
        text == "python" || text == "python3" || text == "py.exe" || candidate.exists()
    })
}

fn executable_name(path: &Path) -> String {
    path.file_name()
        .and_then(|name| name.to_str())
        .unwrap_or_default()
        .to_string()
}

fn pump_backend_log<R>(app: AppHandle, label: &'static str, reader: R)
where
    R: Read + Send + 'static,
{
    thread::spawn(move || {
        let reader = BufReader::new(reader);
        for line in reader.lines().map_while(Result::ok) {
            write_runtime_log(&app, &format!("[vision-backend:{label}] {line}"));
        }
    });
}

fn json_bool(value: &Value, key: &str) -> bool {
    value.get(key).and_then(Value::as_bool).unwrap_or(false)
}

fn backend_url() -> String {
    format!("http://{BACKEND_HOST}:{BACKEND_PORT}")
}

fn write_runtime_log(app: &AppHandle, message: &str) {
    println!("{message}");

    let Ok(app_data) = app.path().app_data_dir() else {
        return;
    };
    if fs::create_dir_all(&app_data).is_err() {
        return;
    }

    let path = app_data.join("desktop-runtime.log");
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(file, "[{}] {}", timestamp_seconds(), message);
    }
}

fn timestamp_seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or_default()
}

fn to_string<E: std::fmt::Display>(error: E) -> String {
    error.to_string()
}
