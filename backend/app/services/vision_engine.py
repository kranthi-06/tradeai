"""
Live chart vision reader for the desktop overlay.

The desktop path intentionally avoids demo/static symbols. Each stream tick is
derived from the currently captured screen/window, then OpenCV, YOLO when
available, and OCR evidence are published to the overlay.
"""
from __future__ import annotations

import asyncio
import ctypes
import importlib
import importlib.util
import io
import math
import os
import re as _re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Awaitable, Callable, Dict, List, Optional, Tuple

cv2 = None
mss = None
np = None
Image = None
YOLO = None
pytesseract = None
torch = None


TRADING_TITLE_HINTS = (
    "tradingview",
    "olymp trade",
    "olymptrade",
    "binance",
    "chart",
    "candlestick",
    "crypto",
    "forex",
    "nse:",
    "bse:",
    "nasdaq:",
    "nyse:",
    "usdt",
    "usd",
    "inr",
    "nifty",
    "banknifty",
)

IGNORED_WINDOW_HINTS = (
    "ghost vision ai",
    "neurotrade ai",
    "desktop-runtime",
    "uvicorn",
    "python",
)

BROWSER_PROCESS_HINTS = (
    "chrome.exe",
    "msedge.exe",
    "firefox.exe",
    "brave.exe",
    "opera.exe",
    "vivaldi.exe",
)

BROWSER_CLASS_HINTS = (
    "chrome_widgetwin",
    "mozilla",
)

SYMBOL_STOPWORDS = {
    "OPEN",
    "HIGH",
    "LOW",
    "CLOSE",
    "VOLUME",
    "WATCHLIST",
    "INDICATORS",
    "ALERT",
    "REPLAY",
    "BUY",
    "SELL",
    "HOLD",
    "TRADE",
    "CHART",
}

OVERLAY_OCR_MARKERS = {
    "GHOST",
    "VISION",
    "CONNECTED",
    "PAUSE",
    "SCREEN",
    "SCANNING",
    "REASONING",
}

ASSET_NAME_SYMBOLS = (
    ("BITCOIN OTC", "BITCOIN OTC"),
    ("BITCOIN OT", "BITCOIN OTC"),
    ("BITCOIN", "BTC/USD"),
    ("ETHEREUM OTC", "ETHEREUM OTC"),
    ("ETHEREUM", "ETH/USD"),
    ("LITECOIN", "LTC/USD"),
    ("DOGECOIN", "DOGE/USD"),
    ("SOLANA", "SOL/USD"),
    ("GOLD", "GOLD"),
    ("SILVER", "SILVER"),
)


def _module_available(module_name: str) -> bool:
    return importlib.util.find_spec(module_name) is not None


def _load_module(module_name: str):
    try:
        return importlib.import_module(module_name)
    except Exception:
        return None


def _ensure_cv2():
    global cv2
    if cv2 is None:
        cv2 = _load_module("cv2")
    return cv2


def _ensure_mss():
    global mss
    if mss is None:
        mss = _load_module("mss")
    return mss


def _ensure_numpy():
    global np
    if np is None:
        np = _load_module("numpy")
    return np


def _ensure_image():
    global Image
    if Image is None:
        Image = _load_module("PIL.Image")
    return Image


def _ensure_yolo():
    global YOLO
    if YOLO is None:
        ultralytics = _load_module("ultralytics")
        YOLO = getattr(ultralytics, "YOLO", None) if ultralytics is not None else None
    return YOLO


def _ensure_pytesseract():
    global pytesseract
    if pytesseract is None:
        pytesseract = _load_module("pytesseract")
    return pytesseract


def _ensure_torch():
    global torch
    if torch is None:
        torch = _load_module("torch")
    return torch


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _safe_float(value, fallback: Optional[float] = None) -> Optional[float]:
    try:
        if value is None or value == "":
            return fallback
        parsed = float(str(value).replace(",", ""))
        if math.isfinite(parsed):
            return parsed
    except (TypeError, ValueError):
        pass
    return fallback


def _round_or_none(value, digits: int = 2):
    parsed = _safe_float(value)
    return round(parsed, digits) if parsed is not None else None


class ChartVisionEngine:
    def __init__(self):
        self.active = False
        self.mode = "idle"
        self.monitor = 1
        self.region: Optional[Dict] = None
        self.symbol: Optional[str] = None
        self.timeframe: Optional[str] = None
        self.frame_count = 0
        self.capture_count = 0
        self.started_at: Optional[str] = None
        self.last_error: Optional[str] = None
        self.last_frame_timestamp: Optional[str] = None
        self.last_processed_frame_timestamp: Optional[str] = None
        self.capture_fps = 0.0
        self.processing_latency_ms: Optional[float] = None
        self.last_source_debug: Dict = {}
        self.last_vision: Dict = {}
        self._last_capture_monotonic: Optional[float] = None
        self._last_good_window_source: Optional[Dict] = None
        self._last_text_fields: Optional[Dict] = None
        self._last_text_source_key: Optional[str] = None
        self._last_yolo_detections: List[str] = []
        self._model = None
        self._model_signature = None
        self._gpu_available_cached: Optional[bool] = None

        repo_root = Path(__file__).resolve().parents[3]
        vision_root = repo_root / "vision"
        env_model_value = str(os.getenv("YOLO_MODEL_PATH", "")).strip()
        env_model = Path(env_model_value).expanduser() if env_model_value else None
        self.model_candidates = [
            env_model if str(env_model) else None,
            repo_root / "best.pt",
            vision_root / "models" / "candlestick_yolov8_best.pt",
            vision_root / "runs" / "detect" / "candlestick_model" / "weights" / "best.pt",
            vision_root / "runs" / "detect" / "runs" / "detect" / "candlestick_model" / "weights" / "best.pt",
        ]
        self.model_path = self._resolve_model_path()
        self.stream_interval_seconds = 0.25
        self.ocr_interval_frames = 2
        self.yolo_interval_frames = 3
        self._stream_task: Optional[asyncio.Task] = None
        self._publish_frame: Optional[Callable[[Dict], Awaitable[None]]] = None

    def set_stream_publisher(self, publisher: Callable[[Dict], Awaitable[None]]):
        self._publish_frame = publisher

    async def start(self, config: Optional[Dict] = None) -> Dict:
        config = config or {}
        self.active = True
        self.mode = config.get("mode") or "active_window"
        self.monitor = int(config.get("monitor") or 1)
        self.region = config.get("region")
        self.symbol = config.get("symbol") or None
        self.timeframe = config.get("timeframe") or None
        self.stream_interval_seconds = max(0.1, float(config.get("stream_interval_seconds", 0.25)))
        self.ocr_interval_frames = max(1, int(config.get("ocr_interval_frames", 2)))
        self.yolo_interval_frames = max(1, int(config.get("yolo_interval_frames", 3)))
        self.started_at = _utc_now()
        self.last_error = None
        self.frame_count = 0
        self.capture_count = 0
        self.last_source_debug = {}
        self.last_vision = {}
        self._last_good_window_source = None
        self._last_text_fields = None
        self._last_text_source_key = None

        if self._stream_task is None or self._stream_task.done():
            self._stream_task = asyncio.create_task(self._stream_loop())
        return self.status()

    async def stop(self) -> Dict:
        self.active = False
        self.mode = "idle"
        if self._stream_task and not self._stream_task.done():
            self._stream_task.cancel()
            try:
                await self._stream_task
            except asyncio.CancelledError:
                pass
        self._stream_task = None
        return self.status()

    def status(self) -> Dict:
        debug = self.last_source_debug or {}
        return {
            "active": self.active,
            "mode": self.mode,
            "monitor": self.monitor,
            "region": self.region,
            "symbol": self.symbol,
            "timeframe": self.timeframe,
            "frame_count": self.frame_count,
            "capture_count": self.capture_count,
            "started_at": self.started_at,
            "last_error": self.last_error,
            "streaming": bool(self._stream_task and not self._stream_task.done()),
            "stream_interval_seconds": self.stream_interval_seconds,
            "capture_fps": round(self.capture_fps, 2),
            "last_frame_timestamp": self.last_frame_timestamp,
            "last_processed_frame_timestamp": self.last_processed_frame_timestamp,
            "processing_latency_ms": self.processing_latency_ms,
            "active_window_title": debug.get("active_window_title"),
            "captured_window_title": debug.get("captured_window_title"),
            "monitor_source": debug.get("monitor_source"),
            "source_kind": debug.get("source_kind"),
            "chart_region": self.last_vision.get("chart_area"),
            "chart_detected": self.last_vision.get("chart_detected", False),
            "source_debug": debug,
            "capabilities": {
                "screen_capture": _module_available("mss"),
                "active_window_capture": os.name == "nt",
                "opencv": _module_available("cv2") and _module_available("numpy"),
                "ocr": _module_available("pytesseract"),
                "yolov8": _module_available("ultralytics"),
                "gpu": self._gpu_available_cached,
                "custom_weights": self.model_path is not None and self.model_path.exists(),
                "model_path": str(self.model_path) if self.model_path else None,
                "model_file": self._model_file_info(self.model_path),
                "model_labels": self._model_labels(),
            },
        }

    async def next_signal(self) -> Dict:
        capture = await asyncio.to_thread(self._capture_active_source)
        if capture is None:
            raise RuntimeError(self.last_error or "Screen capture failed")

        started = time.perf_counter()
        vision, screen_text = await asyncio.to_thread(self._read_frame_context, capture["frame"], capture)
        self.processing_latency_ms = round((time.perf_counter() - started) * 1000, 1)

        title_symbol = self._extract_pair_from_text(capture.get("active_window_title") or "")
        detected_symbol = screen_text.get("symbol") or title_symbol
        detected_timeframe = screen_text.get("timeframe")

        vision["detected_symbol"] = detected_symbol
        vision["active_symbol"] = detected_symbol
        vision["timeframe"] = detected_timeframe
        vision["detected_amount"] = screen_text.get("amount")
        vision["ocr_text_sample"] = screen_text.get("sample")
        vision["ocr_engine"] = screen_text.get("ocr_engine")
        vision["ocr_cached"] = bool(screen_text.get("cached"))
        vision["source_debug"] = {
            **self.last_source_debug,
            "processing_latency_ms": self.processing_latency_ms,
            "last_processed_frame_timestamp": _utc_now(),
        }

        signal_payload, indicators = self._build_visual_signal(vision, screen_text)
        self.frame_count += 1
        timestamp = _utc_now()
        self.last_processed_frame_timestamp = timestamp
        self.last_vision = vision
        self.last_error = None

        return {
            "type": "vision_signal",
            "timestamp": timestamp,
            "source": "screen",
            "symbol": detected_symbol,
            "timeframe": detected_timeframe,
            "signal_payload": signal_payload,
            "signal": signal_payload,
            "indicators": indicators,
            "vision": vision,
        }

    async def _stream_loop(self):
        while self.active:
            loop_start = time.perf_counter()
            try:
                frame = await self.next_signal()
                frame["type"] = "vision_stream_frame"
                if self._publish_frame is not None:
                    await self._publish_frame(frame)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                self.last_error = str(exc)
                if self._publish_frame is not None:
                    await self._publish_frame({
                        "type": "vision_stream_error",
                        "timestamp": _utc_now(),
                        "source": "screen",
                        "symbol": None,
                        "timeframe": None,
                        "signal_payload": {},
                        "signal": {},
                        "indicators": {},
                        "vision": {
                            "chart_detected": False,
                            "patterns": [],
                            "source_debug": self.last_source_debug,
                            "error": str(exc),
                        },
                    })

            elapsed = time.perf_counter() - loop_start
            await asyncio.sleep(max(0.01, self.stream_interval_seconds - elapsed))

    async def analyze_image_bytes(self, image_bytes: bytes, filename: str = "upload") -> Dict:
        frame = await asyncio.to_thread(self._decode_image, image_bytes)
        if frame is None:
            raise RuntimeError(self.last_error or "Image decode failed")
        vision, screen_text = await asyncio.to_thread(
            self._read_frame_context,
            frame,
            {
                "source_kind": "upload",
                "active_window_title": filename,
                "captured_window_title": filename,
                "monitor_source": "upload",
            },
        )
        detected_symbol = screen_text.get("symbol") or self._extract_pair_from_text(filename)
        detected_timeframe = screen_text.get("timeframe")
        vision["detected_symbol"] = detected_symbol
        vision["active_symbol"] = detected_symbol
        vision["timeframe"] = detected_timeframe
        signal_payload, indicators = self._build_visual_signal(vision, screen_text)
        return {
            "type": "upload_analysis",
            "timestamp": _utc_now(),
            "source": "upload",
            "filename": filename,
            "symbol": detected_symbol,
            "timeframe": detected_timeframe,
            "signal_payload": signal_payload,
            "signal": signal_payload,
            "indicators": indicators,
            "vision": vision,
        }

    def _read_frame_context(self, frame, capture_info: Optional[Dict] = None) -> Tuple[Dict, Dict]:
        source_key = (capture_info or {}).get("source_key") or (capture_info or {}).get("active_window_title") or "screen"
        should_ocr = (
            self._last_text_fields is None
            or self._last_text_source_key != source_key
            or self.frame_count % self.ocr_interval_frames == 0
        )

        if should_ocr:
            screen_text = self._detect_text_fields(frame, capture_info)
            self._last_text_fields = screen_text
            self._last_text_source_key = source_key
        else:
            screen_text = dict(self._last_text_fields or {})
            screen_text["cached"] = True

        vision = self._extract_vision_features(frame, screen_text)
        return vision, screen_text

    def _capture_screen(self):
        capture = self._capture_active_source()
        return capture["frame"] if capture else None

    def _capture_active_source(self) -> Optional[Dict]:
        screen_capture = _ensure_mss()
        numpy = _ensure_numpy()
        opencv = _ensure_cv2()
        if screen_capture is None or numpy is None:
            self.last_error = "Screen capture dependencies missing (mss/numpy)"
            return None

        try:
            with screen_capture.mss() as screen:
                source = self._select_capture_source(screen)
                shot = screen.grab(source["bbox"])
                frame = numpy.array(shot)
                if opencv is not None:
                    frame = opencv.cvtColor(frame, opencv.COLOR_BGRA2BGR)

                now_monotonic = time.perf_counter()
                if self._last_capture_monotonic is not None:
                    delta = max(now_monotonic - self._last_capture_monotonic, 0.001)
                    instant_fps = 1.0 / delta
                    self.capture_fps = instant_fps if self.capture_fps <= 0 else (self.capture_fps * 0.75) + (instant_fps * 0.25)
                self._last_capture_monotonic = now_monotonic
                self.capture_count += 1
                self.last_frame_timestamp = _utc_now()

                source_debug = {
                    "source_kind": source.get("source_kind"),
                    "capture_reason": source.get("capture_reason"),
                    "active_window_title": source.get("active_window_title"),
                    "captured_window_title": source.get("captured_window_title"),
                    "captured_process_name": source.get("captured_process_name"),
                    "captured_class_name": source.get("captured_class_name"),
                    "monitor_source": source.get("monitor_source"),
                    "capture_fps": round(self.capture_fps, 2),
                    "capture_bounds": source.get("bbox"),
                    "last_frame_timestamp": self.last_frame_timestamp,
                }
                self.last_source_debug = source_debug
                return {
                    "frame": frame,
                    **source,
                    "capture_fps": self.capture_fps,
                    "last_frame_timestamp": self.last_frame_timestamp,
                }
        except Exception as exc:  # pragma: no cover - depends on desktop permissions
            self.last_error = str(exc)
            return None

    def _select_capture_source(self, screen) -> Dict:
        if self.region:
            bbox = self._normalize_region(self.region, screen)
            foreground = self._foreground_window_info()
            return {
                "bbox": bbox,
                "source_kind": "selected_region",
                "capture_reason": "configured_region",
                "active_window_title": foreground.get("title") if foreground else None,
                "captured_window_title": "Selected chart region",
                "monitor_source": self._monitor_label_for_rect(screen, bbox),
                "source_key": f"region:{bbox}",
            }

        foreground = self._foreground_window_info()
        active_title = foreground.get("title") if foreground else None

        if self.mode in {"active_window", "focused_window", "window"}:
            if foreground and self._is_captureable_window(foreground):
                reason = "foreground_trading_window" if self._looks_like_trading_window(foreground) else "foreground_visible_window"
                return self._window_capture_source(screen, foreground, reason, active_title)

            if foreground and self._is_ignored_window(foreground):
                candidates = self._enumerate_capture_windows()
                if candidates:
                    return self._window_capture_source(screen, candidates[0], "topmost_visible_window_behind_overlay", active_title)

                if self._last_good_window_source:
                    cached = dict(self._last_good_window_source)
                    cached["active_window_title"] = active_title
                    cached["capture_reason"] = "overlay_active_using_last_visible_window"
                    return cached

            if foreground:
                candidates = self._enumerate_capture_windows()
                if candidates:
                    return self._window_capture_source(screen, candidates[0], "topmost_visible_window", active_title)

            if not foreground:
                candidates = self._enumerate_capture_windows()
                if candidates:
                    return self._window_capture_source(screen, candidates[0], "topmost_visible_window", active_title)

        if foreground:
            rect = foreground.get("rect")
            monitor = self._monitor_for_rect(screen.monitors, rect)
        else:
            monitor = self._monitor_by_index(screen.monitors, self.monitor)

        bbox = {
            "left": int(monitor["left"]),
            "top": int(monitor["top"]),
            "width": int(monitor["width"]),
            "height": int(monitor["height"]),
        }
        return {
            "bbox": bbox,
            "source_kind": "monitor",
            "capture_reason": "active_monitor_fallback",
            "active_window_title": active_title,
            "captured_window_title": active_title,
            "monitor_source": self._monitor_label_for_rect(screen, bbox),
            "source_key": f"monitor:{bbox}",
        }

    def _window_capture_source(self, screen, info: Dict, reason: str, active_title: Optional[str]) -> Dict:
        bbox = self._clamp_rect_to_virtual(info["rect"], screen.monitors[0])
        if bbox["width"] < 320 or bbox["height"] < 240:
            monitor = self._monitor_for_rect(screen.monitors, info.get("rect"))
            bbox = {
                "left": int(monitor["left"]),
                "top": int(monitor["top"]),
                "width": int(monitor["width"]),
                "height": int(monitor["height"]),
            }
            source_kind = "monitor"
        else:
            source_kind = "active_window"

        source = {
            "bbox": bbox,
            "source_kind": source_kind,
            "capture_reason": reason,
            "active_window_title": active_title or info.get("title"),
            "captured_window_title": info.get("title"),
            "captured_process_name": info.get("process_name"),
            "captured_class_name": info.get("class_name"),
            "monitor_source": self._monitor_label_for_rect(screen, bbox),
            "source_key": f"window:{info.get('hwnd')}:{info.get('title')}:{bbox}",
        }
        self._last_good_window_source = dict(source)
        return source

    def _normalize_region(self, region: Dict, screen) -> Dict:
        left = int(region.get("left", region.get("x", 0)))
        top = int(region.get("top", region.get("y", 0)))
        width = int(region.get("width", 0))
        height = int(region.get("height", 0))
        if width <= 0 or height <= 0:
            monitor = self._monitor_by_index(screen.monitors, self.monitor)
            width = width or int(monitor["width"])
            height = height or int(monitor["height"])
        return self._clamp_rect_to_virtual(
            {"left": left, "top": top, "right": left + width, "bottom": top + height},
            screen.monitors[0],
        )

    @staticmethod
    def _clamp_rect_to_virtual(rect: Dict, virtual_monitor: Dict) -> Dict:
        left = int(rect.get("left", 0))
        top = int(rect.get("top", 0))
        right = int(rect.get("right", left + rect.get("width", 0)))
        bottom = int(rect.get("bottom", top + rect.get("height", 0)))
        v_left = int(virtual_monitor["left"])
        v_top = int(virtual_monitor["top"])
        v_right = v_left + int(virtual_monitor["width"])
        v_bottom = v_top + int(virtual_monitor["height"])
        left = max(v_left, min(left, v_right - 1))
        top = max(v_top, min(top, v_bottom - 1))
        right = max(left + 1, min(right, v_right))
        bottom = max(top + 1, min(bottom, v_bottom))
        return {"left": left, "top": top, "width": right - left, "height": bottom - top}

    @staticmethod
    def _monitor_by_index(monitors, index: int) -> Dict:
        if len(monitors) <= 1:
            return monitors[0]
        safe_index = min(max(1, int(index)), len(monitors) - 1)
        return monitors[safe_index]

    def _monitor_for_rect(self, monitors, rect: Optional[Dict]) -> Dict:
        if not rect:
            return self._monitor_by_index(monitors, self.monitor)
        best_monitor = self._monitor_by_index(monitors, self.monitor)
        best_overlap = -1
        for monitor in monitors[1:] or monitors:
            left = max(int(monitor["left"]), int(rect["left"]))
            top = max(int(monitor["top"]), int(rect["top"]))
            right = min(int(monitor["left"]) + int(monitor["width"]), int(rect["right"]))
            bottom = min(int(monitor["top"]) + int(monitor["height"]), int(rect["bottom"]))
            overlap = max(0, right - left) * max(0, bottom - top)
            if overlap > best_overlap:
                best_overlap = overlap
                best_monitor = monitor
        return best_monitor

    def _monitor_label_for_rect(self, screen, bbox: Dict) -> str:
        monitor = self._monitor_for_rect(
            screen.monitors,
            {
                "left": bbox["left"],
                "top": bbox["top"],
                "right": bbox["left"] + bbox["width"],
                "bottom": bbox["top"] + bbox["height"],
            },
        )
        try:
            index = list(screen.monitors).index(monitor)
        except ValueError:
            index = self.monitor
        return f"Monitor {index} ({monitor['width']}x{monitor['height']})"

    def _foreground_window_info(self) -> Optional[Dict]:
        if os.name != "nt":
            return None
        try:
            hwnd = ctypes.windll.user32.GetForegroundWindow()
            return self._window_info(hwnd)
        except Exception:
            return None

    def _window_info(self, hwnd) -> Optional[Dict]:
        if not hwnd:
            return None
        try:
            from ctypes import wintypes

            user32 = ctypes.windll.user32
            if not user32.IsWindowVisible(hwnd) or user32.IsIconic(hwnd):
                return None

            length = user32.GetWindowTextLengthW(hwnd)
            buffer = ctypes.create_unicode_buffer(max(length + 1, 256))
            user32.GetWindowTextW(hwnd, buffer, len(buffer))
            title = buffer.value.strip()

            class_buffer = ctypes.create_unicode_buffer(256)
            user32.GetClassNameW(hwnd, class_buffer, len(class_buffer))
            class_name = class_buffer.value.strip()

            rect = wintypes.RECT()
            if not user32.GetWindowRect(hwnd, ctypes.byref(rect)):
                return None

            rect_source = "window_rect"
            try:
                frame_rect = wintypes.RECT()
                result = ctypes.windll.dwmapi.DwmGetWindowAttribute(
                    hwnd,
                    9,  # DWMWA_EXTENDED_FRAME_BOUNDS
                    ctypes.byref(frame_rect),
                    ctypes.sizeof(frame_rect),
                )
                if result == 0 and frame_rect.right > frame_rect.left and frame_rect.bottom > frame_rect.top:
                    rect = frame_rect
                    rect_source = "extended_frame"
            except Exception:
                pass

            pid = wintypes.DWORD()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
            process_path = self._process_path_for_pid(int(pid.value))
            process_name = Path(process_path).name.lower() if process_path else None
            width = int(rect.right - rect.left)
            height = int(rect.bottom - rect.top)
            if width <= 0 or height <= 0:
                return None

            return {
                "hwnd": int(hwnd),
                "pid": int(pid.value),
                "process_name": process_name,
                "process_path": process_path,
                "class_name": class_name,
                "title": title,
                "rect": {
                    "left": int(rect.left),
                    "top": int(rect.top),
                    "right": int(rect.right),
                    "bottom": int(rect.bottom),
                    "width": width,
                    "height": height,
                },
                "area": width * height,
                "rect_source": rect_source,
            }
        except Exception:
            return None

    @staticmethod
    def _process_path_for_pid(pid: int) -> Optional[str]:
        if os.name != "nt" or not pid:
            return None
        try:
            from ctypes import wintypes

            kernel32 = ctypes.windll.kernel32
            process_query_limited_information = 0x1000
            kernel32.OpenProcess.restype = wintypes.HANDLE
            handle = kernel32.OpenProcess(process_query_limited_information, False, pid)
            if not handle:
                return None
            try:
                size = wintypes.DWORD(1024)
                buffer = ctypes.create_unicode_buffer(size.value)
                if kernel32.QueryFullProcessImageNameW(handle, 0, buffer, ctypes.byref(size)):
                    return buffer.value
            finally:
                kernel32.CloseHandle(handle)
        except Exception:
            return None
        return None

    def _enumerate_capture_windows(self) -> List[Dict]:
        if os.name != "nt":
            return []
        windows: List[Dict] = []
        try:
            enum_proc = ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)

            def callback(hwnd, _lparam):
                info = self._window_info(hwnd)
                if info and self._is_captureable_window(info):
                    windows.append(info)
                return True

            ctypes.windll.user32.EnumWindows(enum_proc(callback), 0)
        except Exception:
            return []

        return windows

    def _enumerate_trading_windows(self) -> List[Dict]:
        return [window for window in self._enumerate_capture_windows() if self._looks_like_trading_window(window)]

    def _is_captureable_window(self, info: Dict) -> bool:
        rect = info.get("rect") or {}
        return (
            not self._is_ignored_window(info)
            and int(rect.get("width", 0)) >= 320
            and int(rect.get("height", 0)) >= 240
            and (bool(info.get("title")) or self._is_browser_window(info))
        )

    def _is_candidate_capture_window(self, info: Dict) -> bool:
        return self._is_captureable_window(info) and self._looks_like_trading_window(info)

    def _looks_like_trading_window(self, info: Dict) -> bool:
        return self._looks_like_trading_title(info.get("title", "")) or self._is_browser_window(info)

    @staticmethod
    def _is_browser_window(info: Dict) -> bool:
        process = str(info.get("process_name") or "").lower()
        class_name = str(info.get("class_name") or "").lower()
        return (
            any(hint in process for hint in BROWSER_PROCESS_HINTS)
            or any(hint in class_name for hint in BROWSER_CLASS_HINTS)
        )

    @staticmethod
    def _is_ignored_window(info: Dict) -> bool:
        title = str(info.get("title") or "").lower()
        process = str(info.get("process_name") or "").lower()
        return any(hint in title for hint in IGNORED_WINDOW_HINTS) or any(hint in process for hint in IGNORED_WINDOW_HINTS)

    @staticmethod
    def _looks_like_trading_title(title: str) -> bool:
        text = title.lower()
        if any(hint in text for hint in TRADING_TITLE_HINTS):
            return True
        return bool(_re.search(r"\b[A-Z]{2,12}\s*[/:-]?\s*(USDT|USD|INR|BTC|ETH)\b", title.upper()))

    def _decode_image(self, image_bytes: bytes):
        image_module = _ensure_image()
        numpy = _ensure_numpy()
        opencv = _ensure_cv2()
        if image_module is None or numpy is None:
            self.last_error = "Image decode dependencies missing (Pillow/numpy)"
            return None
        image = image_module.open(io.BytesIO(image_bytes)).convert("RGB")
        frame = numpy.array(image)
        if opencv is not None:
            frame = opencv.cvtColor(frame, opencv.COLOR_RGB2BGR)
        return frame

    def _extract_vision_features(self, frame, text_fields: Optional[Dict] = None) -> Dict:
        if frame is None:
            raise RuntimeError("No frame to analyze")
        opencv = _ensure_cv2()
        numpy = _ensure_numpy()
        if opencv is None or numpy is None:
            raise RuntimeError("OpenCV/numpy not available for vision inference")

        text_fields = text_fields or {}
        height, width = frame.shape[:2]
        chart_area = self._detect_chart_region(frame)
        candles = self._detect_candles(frame, chart_area)
        chart_crop = self._crop(frame, chart_area)
        gray = opencv.cvtColor(chart_crop, opencv.COLOR_BGR2GRAY)
        edges = opencv.Canny(gray, 60, 150)
        edge_density = float(numpy.mean(edges > 0)) if edges.size else 0.0
        color_bias = self._candle_color_bias(candles)
        trend_direction, trend_strength = self._trend_from_candles(candles, chart_area)
        price_mapper = self._price_mapper(text_fields.get("price_labels") or [], chart_area)
        support_levels, resistance_levels = self._support_resistance_from_candles(candles, price_mapper)
        last_price = self._last_price_from_candles(candles, price_mapper)
        atr = self._atr_from_candles(candles, price_mapper)

        yolo_detections = self._run_yolo(frame)
        patterns = list(dict.fromkeys(yolo_detections + self._detect_patterns_from_candles(candles, trend_direction)))
        chart_detected = bool(
            chart_area.get("confidence", 0) >= 0.35
            and (len(candles) >= 5 or edge_density >= 0.025 or yolo_detections)
        )

        return {
            "summary": self._vision_summary(chart_detected, candles, trend_direction),
            "chart_detected": chart_detected,
            "chart_area": chart_area,
            "patterns": patterns,
            "yolo_detections": yolo_detections,
            "yolo_active": bool(yolo_detections),
            "yolo_available": _ensure_yolo() is not None and self._resolve_model_path() is not None,
            "candles": {
                "count": len(candles),
                "green": sum(1 for candle in candles if candle.get("color") == "green"),
                "red": sum(1 for candle in candles if candle.get("color") == "red"),
                "last_color": candles[-1].get("color") if candles else None,
                "sample": candles[-12:],
            },
            "candle_count": len(candles),
            "color_bias": round(color_bias, 4),
            "support_levels": support_levels,
            "resistance_levels": resistance_levels,
            "trendlines": [
                {
                    "slope": round(self._screen_slope_from_candles(candles), 4),
                    "direction": trend_direction,
                }
            ],
            "trend_direction": trend_direction,
            "trend_strength": round(trend_strength, 1),
            "last_price": last_price,
            "atr": atr,
            "price_axis_detected": bool(price_mapper),
            "price_labels": text_fields.get("price_labels") or [],
            "frame": {"width": width, "height": height},
            "debug": {
                "edge_density": round(edge_density, 4),
                "chart_region_confidence": chart_area.get("confidence", 0),
                "ocr_tokens": len(text_fields.get("tokens") or []),
            },
        }

    def _detect_chart_region(self, frame) -> Dict:
        opencv = _ensure_cv2()
        numpy = _ensure_numpy()
        height, width = frame.shape[:2]
        if opencv is None or numpy is None:
            return {"x": 0, "y": 0, "width": width, "height": height, "confidence": 0.0}

        scale = min(1.0, 960.0 / max(width, 1))
        resized = opencv.resize(frame, (int(width * scale), int(height * scale))) if scale < 1.0 else frame
        rh, rw = resized.shape[:2]
        gray = opencv.cvtColor(resized, opencv.COLOR_BGR2GRAY)
        gray = opencv.GaussianBlur(gray, (3, 3), 0)
        edges = opencv.Canny(gray, 45, 130)

        hsv = opencv.cvtColor(resized, opencv.COLOR_BGR2HSV)
        green = opencv.inRange(hsv, (35, 35, 35), (95, 255, 255))
        red_a = opencv.inRange(hsv, (0, 35, 35), (14, 255, 255))
        red_b = opencv.inRange(hsv, (165, 35, 35), (180, 255, 255))
        color_mask = opencv.bitwise_or(green, opencv.bitwise_or(red_a, red_b))
        combined = opencv.bitwise_or(edges, color_mask)
        combined[: max(1, int(rh * 0.06)), :] = 0
        kernel = opencv.getStructuringElement(opencv.MORPH_RECT, (17, 9))
        combined = opencv.morphologyEx(combined, opencv.MORPH_CLOSE, kernel, iterations=2)
        combined = opencv.dilate(combined, kernel, iterations=1)
        contours, _ = opencv.findContours(combined, opencv.RETR_EXTERNAL, opencv.CHAIN_APPROX_SIMPLE)

        best = None
        best_score = 0.0
        for contour in contours:
            x, y, w, h = opencv.boundingRect(contour)
            if w < rw * 0.28 or h < rh * 0.22:
                continue
            area_ratio = (w * h) / max(1, rw * rh)
            if area_ratio > 0.96:
                area_ratio *= 0.55
            roi_edges = edges[y : y + h, x : x + w]
            roi_color = color_mask[y : y + h, x : x + w]
            edge_score = float(numpy.mean(roi_edges > 0)) if roi_edges.size else 0.0
            color_score = float(numpy.mean(roi_color > 0)) if roi_color.size else 0.0
            center_bonus = 1.0 - min(0.45, abs((x + w / 2) - (rw / 2)) / max(rw, 1))
            score = (area_ratio * 0.55) + (edge_score * 4.0) + (color_score * 3.0) + (center_bonus * 0.08)
            if score > best_score:
                best_score = score
                best = (x, y, w, h, edge_score, color_score)

        if not best:
            edge_density = float(numpy.mean(edges > 0)) if edges.size else 0.0
            return {
                "x": 0,
                "y": 0,
                "width": width,
                "height": height,
                "confidence": round(min(0.45, edge_density * 8), 2),
            }

        x, y, w, h, edge_score, color_score = best
        inv_scale = 1.0 / scale
        confidence = min(0.96, 0.32 + edge_score * 6 + color_score * 4 + (w * h / max(1, rw * rh)) * 0.35)
        return {
            "x": int(x * inv_scale),
            "y": int(y * inv_scale),
            "width": int(w * inv_scale),
            "height": int(h * inv_scale),
            "confidence": round(confidence, 2),
        }

    @staticmethod
    def _crop(frame, area: Dict):
        h, w = frame.shape[:2]
        x = max(0, min(int(area.get("x", 0)), w - 1))
        y = max(0, min(int(area.get("y", 0)), h - 1))
        right = max(x + 1, min(x + int(area.get("width", w)), w))
        bottom = max(y + 1, min(y + int(area.get("height", h)), h))
        return frame[y:bottom, x:right]

    def _detect_candles(self, frame, chart_area: Dict) -> List[Dict]:
        opencv = _ensure_cv2()
        numpy = _ensure_numpy()
        if opencv is None or numpy is None:
            return []

        crop = self._crop(frame, chart_area)
        ch, cw = crop.shape[:2]
        if ch < 80 or cw < 120:
            return []

        hsv = opencv.cvtColor(crop, opencv.COLOR_BGR2HSV)
        green = opencv.inRange(hsv, (35, 35, 35), (95, 255, 255))
        red_a = opencv.inRange(hsv, (0, 35, 35), (14, 255, 255))
        red_b = opencv.inRange(hsv, (165, 35, 35), (180, 255, 255))
        masks = [("green", green), ("red", opencv.bitwise_or(red_a, red_b))]
        kernel = opencv.getStructuringElement(opencv.MORPH_RECT, (2, 3))
        candles: List[Dict] = []

        for color, mask in masks:
            mask = opencv.morphologyEx(mask, opencv.MORPH_OPEN, kernel, iterations=1)
            contours, _ = opencv.findContours(mask, opencv.RETR_EXTERNAL, opencv.CHAIN_APPROX_SIMPLE)
            for contour in contours:
                x, y, w, h = opencv.boundingRect(contour)
                area = opencv.contourArea(contour)
                if area < 4:
                    continue
                if h < max(4, ch * 0.006) or w < 1:
                    continue
                if w > max(26, cw * 0.055) or h > ch * 0.9:
                    continue
                if h / max(w, 1) < 0.45:
                    continue
                abs_x = int(chart_area["x"] + x)
                abs_y = int(chart_area["y"] + y)
                close_y = abs_y if color == "green" else abs_y + h
                candles.append({
                    "x": abs_x,
                    "y": abs_y,
                    "width": int(w),
                    "height": int(h),
                    "top": abs_y,
                    "bottom": abs_y + int(h),
                    "center_x": abs_x + int(w / 2),
                    "center_y": abs_y + int(h / 2),
                    "close_y": int(close_y),
                    "color": color,
                })

        candles.sort(key=lambda item: item["center_x"])
        deduped: List[Dict] = []
        min_gap = max(3, int(cw * 0.004))
        for candle in candles:
            if deduped and abs(candle["center_x"] - deduped[-1]["center_x"]) <= min_gap:
                if candle["height"] * candle["width"] > deduped[-1]["height"] * deduped[-1]["width"]:
                    deduped[-1] = candle
                continue
            deduped.append(candle)
        return deduped[-260:]

    @staticmethod
    def _candle_color_bias(candles: List[Dict]) -> float:
        if not candles:
            return 0.0
        recent = candles[-40:]
        green = sum(1 for candle in recent if candle.get("color") == "green")
        red = sum(1 for candle in recent if candle.get("color") == "red")
        return (green - red) / max(1, len(recent))

    def _trend_from_candles(self, candles: List[Dict], chart_area: Dict) -> Tuple[str, float]:
        if len(candles) < 5:
            return "sideways", 0.0
        sample = candles[-80:]
        first = sample[: max(2, len(sample) // 3)]
        last = sample[-max(2, len(sample) // 3) :]
        first_y = sum(candle["close_y"] for candle in first) / len(first)
        last_y = sum(candle["close_y"] for candle in last) / len(last)
        delta = first_y - last_y
        strength = min(100.0, abs(delta) / max(1, chart_area.get("height", 1)) * 260)
        if strength < 8:
            return "sideways", strength
        return ("up" if delta > 0 else "down"), strength

    @staticmethod
    def _screen_slope_from_candles(candles: List[Dict]) -> float:
        if len(candles) < 2:
            return 0.0
        first = candles[0]
        last = candles[-1]
        return (last["close_y"] - first["close_y"]) / max(1, last["center_x"] - first["center_x"])

    def _price_mapper(self, price_labels: List[Dict], chart_area: Dict):
        numpy = _ensure_numpy()
        if numpy is None:
            return None
        labels = [
            label for label in price_labels
            if _safe_float(label.get("value")) is not None
            and chart_area["y"] - 30 <= label.get("y", -999999) <= chart_area["y"] + chart_area["height"] + 30
        ]
        values = []
        for label in labels:
            value = _safe_float(label.get("value"))
            if value is not None:
                values.append((float(label["y"]), value))
        unique = []
        seen = set()
        for y, value in values:
            key = (round(y / 4), round(value, 4))
            if key in seen:
                continue
            seen.add(key)
            unique.append((y, value))
        if len(unique) < 2:
            return None
        ys = numpy.array([item[0] for item in unique], dtype=float)
        prices = numpy.array([item[1] for item in unique], dtype=float)
        if float(prices.max() - prices.min()) <= 0:
            return None
        slope, intercept = numpy.polyfit(ys, prices, 1)
        if not math.isfinite(float(slope)) or abs(float(slope)) < 1e-9:
            return None

        def mapper(y):
            return round(float(slope * y + intercept), 4)

        return mapper

    def _support_resistance_from_candles(self, candles: List[Dict], price_mapper) -> Tuple[List[float], List[float]]:
        numpy = _ensure_numpy()
        if price_mapper is None or numpy is None or len(candles) < 5:
            return [], []
        recent = candles[-120:]
        lows = [candle["bottom"] for candle in recent]
        highs = [candle["top"] for candle in recent]
        support_y = [float(numpy.percentile(lows, pct)) for pct in (75, 88)]
        resistance_y = [float(numpy.percentile(highs, pct)) for pct in (25, 12)]
        supports = [price_mapper(y) for y in support_y]
        resistances = [price_mapper(y) for y in resistance_y]
        return self._clean_price_levels(supports), self._clean_price_levels(resistances)

    @staticmethod
    def _clean_price_levels(levels: List[float]) -> List[float]:
        clean = []
        for level in levels:
            rounded = _round_or_none(level, 4)
            if rounded is None:
                continue
            if all(abs(rounded - existing) > max(0.0001, abs(existing) * 0.0002) for existing in clean):
                clean.append(rounded)
        return clean[:2]

    @staticmethod
    def _last_price_from_candles(candles: List[Dict], price_mapper):
        if price_mapper is None or not candles:
            return None
        return _round_or_none(price_mapper(candles[-1]["close_y"]), 4)

    @staticmethod
    def _atr_from_candles(candles: List[Dict], price_mapper):
        if price_mapper is None or len(candles) < 5:
            return None
        ranges = []
        for candle in candles[-20:]:
            high = price_mapper(candle["top"])
            low = price_mapper(candle["bottom"])
            ranges.append(abs(high - low))
        return _round_or_none(sum(ranges) / max(1, len(ranges)), 4)

    def _detect_patterns_from_candles(self, candles: List[Dict], trend_direction: str) -> List[str]:
        if len(candles) < 3:
            return []
        patterns: List[str] = []
        last = candles[-1]
        prev = candles[-2]
        median_body = sorted(candle["height"] for candle in candles[-20:])[len(candles[-20:]) // 2]

        if last["color"] == "green" and prev["color"] == "red" and last["height"] >= prev["height"] * 1.15:
            patterns.append("Bullish Engulfing")
        if last["color"] == "red" and prev["color"] == "green" and last["height"] >= prev["height"] * 1.15:
            patterns.append("Bearish Engulfing")
        if last["height"] <= max(4, median_body * 0.45):
            patterns.append("Doji Compression")
        if trend_direction == "up":
            patterns.append("Higher Low")
        elif trend_direction == "down":
            patterns.append("Lower High")

        recent = candles[-8:]
        prior = candles[-28:-8] if len(candles) >= 28 else candles[:-8]
        if prior and recent:
            recent_high = min(candle["top"] for candle in recent)
            prior_high = min(candle["top"] for candle in prior)
            recent_low = max(candle["bottom"] for candle in recent)
            prior_low = max(candle["bottom"] for candle in prior)
            if recent_high < prior_high:
                patterns.append("Bullish Breakout")
            if recent_low > prior_low:
                patterns.append("Bearish Breakdown")

        return list(dict.fromkeys(patterns))[:5]

    @staticmethod
    def _vision_summary(chart_detected: bool, candles: List[Dict], trend_direction: str) -> str:
        if not chart_detected:
            return "No active candlestick chart detected in the captured screen region"
        return f"Detected {len(candles)} candle bodies from the active screen; visual trend is {trend_direction}"

    def _run_yolo(self, frame) -> List[str]:
        self.model_path = self._resolve_model_path()
        yolo_cls = _ensure_yolo()
        if yolo_cls is None or self.model_path is None:
            self._model = None
            self._model_signature = None
            self._last_yolo_detections = []
            return []
        if self.frame_count % self.yolo_interval_frames != 0 and self._last_yolo_detections:
            return self._last_yolo_detections
        try:
            model_signature = self._model_file_signature(self.model_path)
            if self._model is None or self._model_signature != model_signature:
                self._model = yolo_cls(str(self.model_path))
                self._model_signature = model_signature
            kwargs = {"source": frame, "save": False, "imgsz": 640, "conf": 0.35, "verbose": False}
            device = self._yolo_device()
            if device is not None:
                kwargs["device"] = device
            results = self._model.predict(**kwargs)
            names = getattr(results[0], "names", {})
            boxes = getattr(results[0], "boxes", None)
            if boxes is None:
                self._last_yolo_detections = []
                return []
            classes = boxes.cls.cpu().numpy().astype(int).tolist()
            detections = [self._format_detection_label(names.get(cls, str(cls))) for cls in classes[:8]]
            self._last_yolo_detections = detections
            return detections
        except Exception as exc:  # pragma: no cover - model/runtime dependent
            self.last_error = str(exc)
            self._last_yolo_detections = []
            return []

    def _detect_text_fields(self, frame, capture_info: Optional[Dict] = None) -> Dict:
        ocr = _ensure_pytesseract()
        opencv = _ensure_cv2()
        numpy = _ensure_numpy()
        title = (capture_info or {}).get("active_window_title") or (capture_info or {}).get("captured_window_title") or ""
        empty = {
            "symbol": self._extract_pair_from_text(title),
            "timeframe": self._extract_timeframe_from_text(title),
            "amount": None,
            "sample": title[:240] if title else None,
            "tokens": [],
            "price_labels": [],
            "ocr_engine": "title-only",
        }
        if ocr is None or opencv is None or numpy is None:
            return empty

        try:
            h, w = frame.shape[:2]
            region_defs = [
                ("header", 0, 0, int(w * 0.78), max(90, int(h * 0.18))),
                ("right_axis", int(w * 0.76), 0, w, h),
                ("bottom_axis", 0, int(h * 0.78), w, h),
            ]
            tokens: List[Dict] = []
            text_parts = [title]
            price_labels: List[Dict] = []

            for name, left, top, right, bottom in region_defs:
                crop = frame[top:bottom, left:right]
                if crop.size == 0:
                    continue
                scale = 1.55
                gray = opencv.cvtColor(crop, opencv.COLOR_BGR2GRAY)
                gray = opencv.resize(gray, None, fx=scale, fy=scale, interpolation=opencv.INTER_CUBIC)
                gray = opencv.bilateralFilter(gray, 5, 35, 35)
                _, thresh = opencv.threshold(gray, 0, 255, opencv.THRESH_BINARY + opencv.THRESH_OTSU)
                data = ocr.image_to_data(thresh, config="--psm 6 --oem 3", output_type=ocr.Output.DICT)
                count = len(data.get("text", []))
                for index in range(count):
                    raw = str(data["text"][index] or "").strip()
                    if not raw:
                        continue
                    conf = _safe_float(data.get("conf", [0])[index], 0)
                    if conf is not None and conf < 20:
                        continue
                    x = left + int(float(data["left"][index]) / scale)
                    y = top + int(float(data["top"][index]) / scale)
                    token = {
                        "text": raw,
                        "confidence": round(float(conf or 0), 1),
                        "x": x,
                        "y": y,
                        "width": int(float(data["width"][index]) / scale),
                        "height": int(float(data["height"][index]) / scale),
                        "region": name,
                    }
                    tokens.append(token)
                    text_parts.append(raw)
                    if name == "right_axis":
                        price = self._number_token(raw)
                        if price is not None:
                            price_labels.append({
                                "text": raw,
                                "value": price,
                                "x": x,
                                "y": y + int(token["height"] / 2),
                                "confidence": token["confidence"],
                            })

            text = " ".join(text_parts)
            tokens = self._remove_overlay_ocr_tokens(tokens, w, h)
            text = " ".join([title] + [token["text"] for token in tokens])
            price_labels = self._remove_overlay_price_labels(price_labels, tokens)
            return {
                "symbol": self._extract_pair_from_text(text),
                "timeframe": self._extract_timeframe_from_text(text),
                "amount": self._extract_amount_from_text(text),
                "sample": " ".join(text.split())[:240],
                "tokens": tokens[:120],
                "price_labels": price_labels[:50],
                "ocr_engine": "pytesseract",
            }
        except Exception:
            return empty

    def _remove_overlay_ocr_tokens(self, tokens: List[Dict], width: int, height: int) -> List[Dict]:
        marker_tokens = [
            token for token in tokens
            if str(token.get("text") or "").upper().strip(" .:/_-") in OVERLAY_OCR_MARKERS
        ]
        if not marker_tokens:
            return tokens

        left = max(0, min(int(token.get("x", 0)) for token in marker_tokens) - 120)
        top = max(0, min(int(token.get("y", 0)) for token in marker_tokens) - 80)
        right = min(width, max(int(token.get("x", 0)) + int(token.get("width", 0)) for token in marker_tokens) + 520)
        bottom = min(height, max(int(token.get("y", 0)) + int(token.get("height", 0)) for token in marker_tokens) + 460)

        def outside_overlay(token: Dict) -> bool:
            center_x = int(token.get("x", 0)) + int(token.get("width", 0)) // 2
            center_y = int(token.get("y", 0)) + int(token.get("height", 0)) // 2
            return not (left <= center_x <= right and top <= center_y <= bottom)

        return [token for token in tokens if outside_overlay(token)]

    @staticmethod
    def _remove_overlay_price_labels(price_labels: List[Dict], tokens: List[Dict]) -> List[Dict]:
        if not price_labels:
            return []
        token_positions = {
            (int(token.get("x", 0)), int(token.get("y", 0)), str(token.get("text") or ""))
            for token in tokens
        }
        return [
            label for label in price_labels
            if any(str(label.get("text") or "") == text and abs(int(label.get("x", 0)) - x) <= 2 for x, _y, text in token_positions)
        ]

    @staticmethod
    def _number_token(value: str) -> Optional[float]:
        cleaned = str(value).replace(",", "").strip()
        if not _re.match(r"^\d{1,8}(?:\.\d{1,6})?$", cleaned):
            return None
        number = _safe_float(cleaned)
        if number is None or number <= 0:
            return None
        return number

    def _build_visual_signal(self, vision: Dict, screen_text: Dict) -> Tuple[Dict, Dict]:
        trend_direction = str(vision.get("trend_direction") or "sideways").lower()
        candle_count = int(vision.get("candle_count") or 0)
        chart_confidence = float(vision.get("chart_area", {}).get("confidence") or 0)
        color_bias = float(vision.get("color_bias") or 0)
        trend_strength = float(vision.get("trend_strength") or 0)
        last_price = vision.get("last_price")
        atr = vision.get("atr")
        support = vision.get("support_levels") or []
        resistance = vision.get("resistance_levels") or []
        source_debug = vision.get("source_debug") or {}
        source_title = source_debug.get("captured_window_title") or source_debug.get("active_window_title") or ""
        source_info = {
            "title": source_title,
            "process_name": source_debug.get("captured_process_name"),
            "class_name": source_debug.get("captured_class_name"),
        }
        visible_trading_source = self._looks_like_trading_window(source_info)
        min_required_candles = 3 if visible_trading_source else 5

        indicators = {
            "trend_direction": trend_direction.upper() if trend_direction != "sideways" else "SIDEWAYS",
            "last_price": last_price,
            "atr": atr,
            "overall_score": None,
            "chart_confidence": chart_confidence,
            "candle_count": candle_count,
        }

        if not vision.get("chart_detected") or candle_count < min_required_candles:
            return {}, indicators

        buy_score = 50.0 + (color_bias * 24.0)
        if trend_direction == "up":
            buy_score += min(28.0, trend_strength * 0.34)
        elif trend_direction == "down":
            buy_score -= min(28.0, trend_strength * 0.34)

        patterns = [str(pattern).lower() for pattern in vision.get("patterns", [])]
        if any("bullish" in pattern or "higher low" in pattern for pattern in patterns):
            buy_score += 6.0
        if any("bearish" in pattern or "lower high" in pattern for pattern in patterns):
            buy_score -= 6.0
        buy_score = max(0.0, min(100.0, buy_score))
        sell_score = 100.0 - buy_score

        if buy_score >= 58:
            signal = "BUY"
        elif buy_score <= 42:
            signal = "SELL"
        else:
            signal = "HOLD"

        confidence = 32.0 + (chart_confidence * 32.0) + min(22.0, candle_count * 0.35) + min(14.0, abs(buy_score - 50) * 0.35)
        if vision.get("yolo_active"):
            confidence += 4.0
        confidence = max(45.0, min(95.0, confidence))

        if chart_confidence < 0.48 or candle_count < 12:
            risk_level = "HIGH"
        elif confidence >= 76 and trend_strength >= 18:
            risk_level = "LOW"
        else:
            risk_level = "MODERATE"

        reasons = [
            f"Captured active screen source: {vision.get('source_debug', {}).get('captured_window_title') or 'current monitor'}",
            f"{candle_count} candle bodies detected in the visible chart region",
            f"Visual trend is {trend_direction} with {trend_strength:.1f}% screen momentum",
        ]
        if screen_text.get("symbol"):
            reasons.append(f"OCR detected symbol {screen_text['symbol']}")
        if screen_text.get("timeframe"):
            reasons.append(f"OCR detected timeframe {screen_text['timeframe']}")
        if vision.get("patterns"):
            reasons.append(f"{vision['patterns'][0]} detected from visible candles")

        indicators["overall_score"] = round(buy_score, 1)

        return {
            "signal": signal,
            "confidence": round(confidence, 1),
            "buy_score": round(buy_score, 1),
            "sell_score": round(sell_score, 1),
            "trend": "BULLISH" if trend_direction == "up" else "BEARISH" if trend_direction == "down" else "NEUTRAL",
            "trend_strength": round(trend_strength, 1),
            "reason": reasons[:5],
            "reasons": reasons[:5],
            "risk_level": risk_level,
            "entry_price": last_price,
            "stop_loss": support[0] if support else None,
            "take_profit": resistance[0] if resistance else None,
            "support_levels": support,
            "resistance_levels": resistance,
            "breakout_alert": self._visual_breakout_label(vision),
            "candle_patterns": vision.get("patterns", []),
            "momentum_strength": round(trend_strength, 1),
            "source": "screen_vision",
        }, indicators

    @staticmethod
    def _visual_breakout_label(vision: Dict) -> str:
        patterns = " ".join(vision.get("patterns", [])).lower()
        if "bullish breakout" in patterns:
            return "Bullish breakout visible"
        if "bearish breakdown" in patterns:
            return "Bearish breakdown visible"
        return "No confirmed breakout"

    def _model_labels(self) -> List[str]:
        names = getattr(self._model, "names", {}) if self._model is not None else {}
        if isinstance(names, dict):
            return [self._format_detection_label(name) for _, name in sorted(names.items())]
        return [self._format_detection_label(name) for name in names]

    @staticmethod
    def _model_file_info(path: Optional[Path]) -> Optional[Dict]:
        if path is None or not path.exists():
            return None
        stat = path.stat()
        return {
            "name": path.name,
            "size_bytes": stat.st_size,
            "modified_at": datetime.fromtimestamp(stat.st_mtime, timezone.utc).isoformat(),
        }

    @staticmethod
    def _format_detection_label(label) -> str:
        return str(label).replace("_", " ").replace("-", " ").title()

    @staticmethod
    def _model_file_signature(path: Path) -> Tuple[str, int, int]:
        stat = path.stat()
        return (str(path.resolve()), stat.st_size, stat.st_mtime_ns)

    def _resolve_model_path(self) -> Optional[Path]:
        for path in self.model_candidates:
            if path is None:
                continue
            if path.exists() and path.stat().st_size > 0:
                return path
        return None

    def _gpu_available(self) -> bool:
        if self._gpu_available_cached is not None:
            return self._gpu_available_cached
        module = _ensure_torch()
        try:
            self._gpu_available_cached = bool(module is not None and module.cuda.is_available())
        except Exception:
            self._gpu_available_cached = False
        return self._gpu_available_cached

    def _yolo_device(self):
        return 0 if self._gpu_available() else None

    @staticmethod
    def _extract_pair_from_text(text: str) -> Optional[str]:
        if _re is None or not text:
            return None
        normalized = text.upper().replace("|", " ").replace("\n", " ")

        exchange_match = _re.search(r"\b(?:BINANCE|NSE|BSE|NASDAQ|NYSE|FOREXCOM|OANDA|COINBASE|BYBIT)[:\s]+([A-Z0-9]{2,15})(?:[/\-:]?(USDT|USD|INR|BTC|ETH))?\b", normalized)
        if exchange_match:
            base = exchange_match.group(1)
            quote = exchange_match.group(2)
            if quote and not base.endswith(quote):
                return f"{base}/{quote}"
            return base if base not in SYMBOL_STOPWORDS else None

        pair_match = _re.search(r"\b([A-Z]{2,12})\s*[/\-:]?\s*(USDT|USD|BUSD|USDC|INR|EUR|GBP|JPY|BTC|ETH)\b", normalized)
        if pair_match:
            base = pair_match.group(1)
            quote = pair_match.group(2)
            if base not in SYMBOL_STOPWORDS and base != quote:
                return f"{base}/{quote}"

        for phrase, symbol in ASSET_NAME_SYMBOLS:
            if phrase in normalized:
                return symbol

        stock_match = _re.search(r"\b(RELIANCE|TCS|INFY|HDFCBANK|ICICIBANK|WIPRO|SBIN|BHARTIARTL|NIFTY|BANKNIFTY|TATAMOTORS|ITC|HINDUNILVR|BAJFINANCE)\b", normalized)
        if stock_match:
            symbol = stock_match.group(1)
            return f"{symbol}.NS" if symbol not in {"NIFTY", "BANKNIFTY"} else symbol

        compact_match = _re.search(r"\b([A-Z]{3,12}(?:USDT|USD|INR))\b", normalized)
        if compact_match and compact_match.group(1) not in SYMBOL_STOPWORDS:
            return compact_match.group(1)
        return None

    @staticmethod
    def _extract_timeframe_from_text(text: str) -> Optional[str]:
        if _re is None or not text:
            return None
        normalized = text.upper().replace("\n", " ")
        compact = _re.sub(r"(?<=\d)\s+(?=S|M|H|D|W)", "", normalized)
        match = _re.search(r"(?<![A-Z0-9])(15S|30S|45S|1M|2M|3M|5M|10M|15M|30M|45M|1H|2H|4H|6H|8H|12H|1D|1W|1MO)(?![A-Z0-9])", compact)
        if match:
            return match.group(1).lower()
        verbose = _re.search(r"\b([1-9][0-9]?)\s*(SEC|SECOND|SECONDS|MIN|MINS|MINUTE|MINUTES|HOUR|HOURS|DAY|DAYS)\b", normalized)
        if not verbose:
            return None
        number, unit = verbose.groups()
        unit_map = {
            "SEC": "s",
            "SECOND": "s",
            "SECONDS": "s",
            "MIN": "m",
            "MINS": "m",
            "MINUTE": "m",
            "MINUTES": "m",
            "HOUR": "h",
            "HOURS": "h",
            "DAY": "d",
            "DAYS": "d",
        }
        return f"{number}{unit_map.get(unit, '')}"

    @staticmethod
    def _extract_amount_from_text(text: str) -> Optional[str]:
        if _re is None or not text:
            return None
        match = _re.search(r"\b(?:RS\.?|INR|USD|\$)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)", text.upper())
        if not match:
            return None
        prefix = match.group(0).split(match.group(1))[0].strip()
        return f"{prefix}{match.group(1)}"


vision_engine = ChartVisionEngine()
