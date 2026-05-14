const COMMANDS: &[&str] = &[
    "window_minimize",
    "window_close",
    "window_open_overlay",
    "window_toggle_always_on_top",
    "window_set_click_through",
    "window_set_overlay_compact",
    "window_get_runtime_status",
    "window_start_drag",
    "performance_get_snapshot",
    "vision_start_live_reading",
    "vision_stop_live_reading",
];

fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)),
    )
    .unwrap();
}
