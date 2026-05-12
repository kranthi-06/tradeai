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
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Awaitable, Callable, Dict, List, Optional, Tuple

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

TIMEFRAME_ORDER = {
    "15s": 0,
    "30s": 0,
    "45s": 0,
    "1m": 1,
    "2m": 1,
    "3m": 1,
    "5m": 2,
    "10m": 2,
    "15m": 3,
    "30m": 3,
    "45m": 3,
    "1h": 4,
    "2h": 4,
    "4h": 5,
    "1d": 6,
    "1w": 7,
}

STRATEGY_PROFILES = {
    "scalping": {
        "name": "Scalping Mode",
        "min_reliability": 56.0,
        "min_edge": 8.0,
        "flip_confirmations": 2,
        "volatility_bias": 1.02,
        "alignment_weight": 0.82,
        "cooldown_frames": 2,
    },
    "swing": {
        "name": "Swing Trading Mode",
        "min_reliability": 64.0,
        "min_edge": 10.0,
        "flip_confirmations": 3,
        "volatility_bias": 0.92,
        "alignment_weight": 1.18,
        "cooldown_frames": 4,
    },
    "conservative": {
        "name": "Conservative Mode",
        "min_reliability": 72.0,
        "min_edge": 13.0,
        "flip_confirmations": 4,
        "volatility_bias": 0.82,
        "alignment_weight": 1.35,
        "cooldown_frames": 6,
    },
    "aggressive": {
        "name": "Aggressive Mode",
        "min_reliability": 50.0,
        "min_edge": 6.0,
        "flip_confirmations": 1,
        "volatility_bias": 1.12,
        "alignment_weight": 0.72,
        "cooldown_frames": 1,
    },
    "trend": {
        "name": "Trend Following Mode",
        "min_reliability": 62.0,
        "min_edge": 9.0,
        "flip_confirmations": 3,
        "volatility_bias": 0.96,
        "alignment_weight": 1.45,
        "cooldown_frames": 3,
    },
    "reversal": {
        "name": "Reversal Hunter Mode",
        "min_reliability": 66.0,
        "min_edge": 11.0,
        "flip_confirmations": 3,
        "volatility_bias": 0.94,
        "alignment_weight": 0.9,
        "cooldown_frames": 3,
    },
}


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
        self.capture_latency_ms: Optional[float] = None
        self.ocr_latency_ms: Optional[float] = None
        self.yolo_latency_ms: Optional[float] = None
        self.last_source_debug: Dict = {}
        self.last_vision: Dict = {}
        self._last_capture_monotonic: Optional[float] = None
        self._last_good_window_source: Optional[Dict] = None
        self._last_good_window_source_at: float = 0.0
        self._last_text_fields: Optional[Dict] = None
        self._last_text_source_key: Optional[str] = None
        self._last_yolo_detections: List[str] = []
        self._last_chart_area: Optional[Dict] = None
        self._last_chart_source_key: Optional[str] = None
        self._roi_reuse_count = 0
        self._last_source_key: Optional[str] = None
        self._last_source_change_at: Optional[str] = None
        self._adaptive_stream_interval = 0.25
        self._consecutive_empty_frames = 0
        self._warmup_task: Optional[asyncio.Task] = None
        self._model_warmed = False
        self._last_pipeline: Dict = {}
        self._yolo_unavailable = False
        self._model = None
        self._model_signature = None
        self._gpu_available_cached: Optional[bool] = None
        self.performance_mode = "balanced"
        self.adaptive_frame_skip = True
        self.idle_mode_enabled = True
        self.max_processing_latency_ms = 320.0
        self.frame_activity_threshold = 1.15
        self.idle_after_frames = 5
        self.ocr_confidence_floor = 30.0
        self.yolo_imgsz = 448
        self.yolo_confidence = 0.45
        self.inference_timeout_seconds = 8.0
        self.inference_timeout_count = 0
        self.last_recovery_at: Optional[str] = None
        self._inference_cooldown_until = 0.0
        self._last_frame_signature = None
        self._last_activity_score: Optional[float] = None
        self._last_active_frame_at = time.perf_counter()
        self._consecutive_inactive_frames = 0
        self.skipped_frame_count = 0
        self.dropped_frame_count = 0
        self.inactive_frame_count = 0
        self._last_yolo_skipped = False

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
        self.strategy_mode = os.getenv("NEUROTRADE_STRATEGY_MODE", "scalping").strip().lower() or "scalping"
        self._signal_memory = deque(maxlen=96)
        self._trend_memory = deque(maxlen=160)
        self._pattern_memory = deque(maxlen=120)
        self._zone_memory = deque(maxlen=80)
        self._timeframe_memory: Dict[str, Dict] = {}
        self._failed_breakout_zones = deque(maxlen=40)
        self._outcome_memory = deque(maxlen=240)
        self._open_trades = deque(maxlen=16)
        self._confidence_memory = deque(maxlen=80)
        self._learning_events = deque(maxlen=160)
        self._opportunity_memory = deque(maxlen=80)
        self._execution_memory = deque(maxlen=160)
        self._lifecycle_events = deque(maxlen=120)
        self._market_memory = deque(maxlen=320)
        self._research_summaries = deque(maxlen=80)
        self._agent_memory = deque(maxlen=260)
        self._cognitive_reflections = deque(maxlen=80)
        self._forecast_memory = deque(maxlen=260)
        self._simulation_errors = deque(maxlen=120)
        self._evolution_memory = deque(maxlen=320)
        self._reasoning_experiments = deque(maxlen=120)
        self._ecosystem_memory = deque(maxlen=420)
        self._federated_updates = deque(maxlen=160)
        self._civilization_memory = deque(maxlen=520)
        self._doctrine_experiments = deque(maxlen=180)
        self._synthetic_economy_memory = deque(maxlen=640)
        self._synthetic_stress_events = deque(maxlen=220)
        self._multiverse_memory = deque(maxlen=720)
        self._universe_experiments = deque(maxlen=240)
        self._ontology_memory = deque(maxlen=820)
        self._conceptual_mutations = deque(maxlen=260)
        self._last_emitted_signal: Optional[str] = None
        self._last_signal_frame = -9999
        self._pending_flip_signal: Optional[str] = None
        self._pending_flip_count = 0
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
        self.strategy_mode = str(config.get("strategy_mode") or self.strategy_mode or "scalping").strip().lower()
        if self.strategy_mode not in STRATEGY_PROFILES:
            self.strategy_mode = "scalping"
        self._apply_performance_config(config)
        self._adaptive_stream_interval = self.stream_interval_seconds
        self.started_at = _utc_now()
        self.last_error = None
        self.frame_count = 0
        self.capture_count = 0
        self.last_source_debug = {}
        self.last_vision = {}
        self._last_good_window_source = None
        self._last_good_window_source_at = 0.0
        self._last_text_fields = None
        self._last_text_source_key = None
        self._last_chart_area = None
        self._last_chart_source_key = None
        self._roi_reuse_count = 0
        self._last_source_key = None
        self._last_source_change_at = self.started_at
        self._consecutive_empty_frames = 0
        self._last_pipeline = {}
        self._yolo_unavailable = False
        self._last_frame_signature = None
        self._last_activity_score = None
        self._last_active_frame_at = time.perf_counter()
        self._consecutive_inactive_frames = 0
        self.skipped_frame_count = 0
        self.dropped_frame_count = 0
        self.inactive_frame_count = 0
        self._last_yolo_skipped = False
        self.inference_timeout_count = 0
        self.last_recovery_at = None
        self._inference_cooldown_until = 0.0
        self._signal_memory.clear()
        self._trend_memory.clear()
        self._pattern_memory.clear()
        self._zone_memory.clear()
        self._timeframe_memory.clear()
        self._failed_breakout_zones.clear()
        self._outcome_memory.clear()
        self._open_trades.clear()
        self._confidence_memory.clear()
        self._learning_events.clear()
        self._opportunity_memory.clear()
        self._execution_memory.clear()
        self._lifecycle_events.clear()
        self._market_memory.clear()
        self._research_summaries.clear()
        self._agent_memory.clear()
        self._cognitive_reflections.clear()
        self._forecast_memory.clear()
        self._simulation_errors.clear()
        self._evolution_memory.clear()
        self._reasoning_experiments.clear()
        self._ecosystem_memory.clear()
        self._federated_updates.clear()
        self._civilization_memory.clear()
        self._doctrine_experiments.clear()
        self._synthetic_economy_memory.clear()
        self._synthetic_stress_events.clear()
        self._multiverse_memory.clear()
        self._universe_experiments.clear()
        self._ontology_memory.clear()
        self._conceptual_mutations.clear()
        self._last_emitted_signal = None
        self._last_signal_frame = -9999
        self._pending_flip_signal = None
        self._pending_flip_count = 0

        self._queue_model_warmup()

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
        if self._warmup_task and not self._warmup_task.done():
            self._warmup_task.cancel()
        self._warmup_task = None
        return self.status()

    async def update_config(self, config: Optional[Dict] = None) -> Dict:
        self._apply_performance_config(config or {})
        self._adaptive_stream_interval = max(self._adaptive_stream_interval, self.stream_interval_seconds)
        return self.status()

    def _apply_performance_config(self, config: Dict):
        mode = str(config.get("performance_mode") or self.performance_mode or "balanced").strip().lower()
        if mode not in {"production", "safe", "balanced", "full"}:
            mode = "balanced"

        profiles = {
            "production": {
                "interval": 0.50,
                "ocr": 12,
                "yolo": 14,
                "imgsz": 320,
                "conf": 0.55,
                "latency": 220.0,
                "confidence_floor": 45.0,
                "activity": 1.45,
                "idle_after": 3,
                "timeout": 5.0,
            },
            "safe": {
                "interval": 0.35,
                "ocr": 8,
                "yolo": 10,
                "imgsz": 384,
                "conf": 0.50,
                "latency": 260.0,
                "confidence_floor": 38.0,
                "activity": 1.30,
                "idle_after": 4,
                "timeout": 6.0,
            },
            "balanced": {
                "interval": 0.22,
                "ocr": 4,
                "yolo": 5,
                "imgsz": 448,
                "conf": 0.45,
                "latency": 320.0,
                "confidence_floor": 30.0,
                "activity": 1.15,
                "idle_after": 5,
                "timeout": 8.0,
            },
            "full": {
                "interval": 0.16,
                "ocr": 2,
                "yolo": 3,
                "imgsz": 512,
                "conf": 0.40,
                "latency": 420.0,
                "confidence_floor": 20.0,
                "activity": 0.95,
                "idle_after": 8,
                "timeout": 10.0,
            },
        }
        profile = profiles[mode]

        requested_interval = float(config.get("stream_interval_seconds", self.stream_interval_seconds or profile["interval"]))
        requested_ocr = int(config.get("ocr_interval_frames", self.ocr_interval_frames or profile["ocr"]))
        requested_yolo = int(config.get("yolo_interval_frames", self.yolo_interval_frames or profile["yolo"]))

        self.performance_mode = mode
        self.adaptive_frame_skip = bool(config.get("adaptive_frame_skip", self.adaptive_frame_skip))
        self.idle_mode_enabled = bool(config.get("idle_mode_enabled", self.idle_mode_enabled))
        self.stream_interval_seconds = max(profile["interval"], requested_interval, 0.1)
        self.ocr_interval_frames = max(profile["ocr"], requested_ocr, 1)
        self.yolo_interval_frames = max(profile["yolo"], requested_yolo, 1)
        self.max_processing_latency_ms = float(config.get("max_processing_latency_ms", profile["latency"]))
        self.frame_activity_threshold = float(config.get("frame_activity_threshold", profile["activity"]))
        self.idle_after_frames = max(1, int(config.get("idle_after_frames", profile["idle_after"])))
        self.ocr_confidence_floor = float(config.get("ocr_confidence_floor", profile["confidence_floor"]))
        self.yolo_imgsz = int(config.get("yolo_imgsz", profile["imgsz"]))
        self.yolo_confidence = float(config.get("yolo_confidence", profile["conf"]))
        self.inference_timeout_seconds = float(config.get("inference_timeout_seconds", profile["timeout"]))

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
            "performance_mode": self.performance_mode,
            "adaptive_frame_skip": self.adaptive_frame_skip,
            "idle_mode_enabled": self.idle_mode_enabled,
            "idle_mode": self._in_idle_mode(),
            "inference_timeout_seconds": self.inference_timeout_seconds,
            "inference_timeout_count": self.inference_timeout_count,
            "last_recovery_at": self.last_recovery_at,
            "strategy_mode": self.strategy_mode,
            "strategy_name": self._strategy_profile().get("name"),
            "memory": {
                "signals": len(self._signal_memory),
                "trends": len(self._trend_memory),
                "patterns": len(self._pattern_memory),
                "zones": len(self._zone_memory),
                "outcomes": len(self._outcome_memory),
                "open_trades": len(self._open_trades),
                "opportunities": len(self._opportunity_memory),
                "execution_events": len(self._execution_memory),
                "lifecycle_events": len(self._lifecycle_events),
                "market_memory": len(self._market_memory),
                "research_summaries": len(self._research_summaries),
                "agent_memory": len(self._agent_memory),
                "cognitive_reflections": len(self._cognitive_reflections),
                "forecast_memory": len(self._forecast_memory),
                "simulation_errors": len(self._simulation_errors),
                "evolution_memory": len(self._evolution_memory),
                "reasoning_experiments": len(self._reasoning_experiments),
                "ecosystem_memory": len(self._ecosystem_memory),
                "federated_updates": len(self._federated_updates),
                "civilization_memory": len(self._civilization_memory),
                "doctrine_experiments": len(self._doctrine_experiments),
                "synthetic_economies": len(self._synthetic_economy_memory),
                "synthetic_stress_events": len(self._synthetic_stress_events),
                "multiverse_memory": len(self._multiverse_memory),
                "universe_experiments": len(self._universe_experiments),
                "ontology_memory": len(self._ontology_memory),
                "conceptual_mutations": len(self._conceptual_mutations),
                "timeframes": sorted(self._timeframe_memory.keys(), key=lambda item: TIMEFRAME_ORDER.get(item, 99)),
            },
            "capture_latency_ms": self.capture_latency_ms,
            "ocr_latency_ms": self.ocr_latency_ms,
            "yolo_latency_ms": self.yolo_latency_ms,
            "adaptive_interval_ms": round(self._adaptive_stream_interval * 1000, 1),
            "dropped_frame_count": self.dropped_frame_count,
            "skipped_frame_count": self.skipped_frame_count,
            "inactive_frame_count": self.inactive_frame_count,
            "frame_activity_score": self._last_activity_score,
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
                "model_warmed": self._model_warmed,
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
            "capture_latency_ms": self.capture_latency_ms,
            "ocr_latency_ms": self.ocr_latency_ms,
            "yolo_latency_ms": self.yolo_latency_ms,
            "adaptive_interval_ms": round(self._adaptive_stream_interval * 1000, 1),
            "stream_frame_age_ms": 0,
            "frame_count": self.frame_count,
            "ocr_confidence": vision.get("ocr_confidence"),
            "symbol_confidence": screen_text.get("symbol_confidence"),
            "timeframe_confidence": screen_text.get("timeframe_confidence"),
            "price_extraction_confidence": screen_text.get("price_extraction_confidence"),
            "roi_reused": self._last_pipeline.get("roi_reused"),
            "yolo_skipped": self._last_pipeline.get("yolo_skipped"),
            "yolo_device": self._last_pipeline.get("yolo_device"),
            "performance_mode": self.performance_mode,
            "idle_mode": self._in_idle_mode(),
            "frame_activity_score": self._last_activity_score,
            "dropped_frame_count": self.dropped_frame_count,
            "skipped_frame_count": self.skipped_frame_count,
            "inactive_frame_count": self.inactive_frame_count,
            "frame_queue_depth": 0,
            "frame_skip_reason": self._last_pipeline.get("skip_reason"),
            "inference_timeout_count": self.inference_timeout_count,
            "pipeline": self._last_pipeline,
            "last_processed_frame_timestamp": _utc_now(),
        }

        context = self._build_context_snapshot(vision, screen_text)
        vision["context"] = context
        signal_payload, indicators = self._build_visual_signal(vision, screen_text)
        if signal_payload:
            quant = self._quant_decision_engine(vision, screen_text, signal_payload, indicators)
            signal_payload.update(quant)
            signal_payload["performance_mode"] = self.performance_mode
            if self.performance_mode != "production":
                execution = self._trade_lifecycle_engine(vision, screen_text, signal_payload, indicators)
                signal_payload.update(execution)
            if self._should_run_meta_intelligence(vision):
                meta = self._meta_intelligence_engine(vision, screen_text, signal_payload, indicators)
                signal_payload.update(meta)
                cognitive = self._cognitive_architecture_engine(vision, screen_text, signal_payload, indicators)
                signal_payload.update(cognitive)
                decision = cognitive.get("cognitive_decision") or {}
                if decision.get("final_signal") and decision.get("final_signal") != signal_payload.get("signal"):
                    signal_payload["signal"] = decision["final_signal"]
                    signal_payload["confidence"] = decision.get("final_confidence", signal_payload.get("confidence"))
                    signal_payload.setdefault("reasons", [])
                    signal_payload["reasons"] = list(signal_payload.get("reasons") or [])[:4] + [decision.get("reason")]
            if self._should_run_deep_intelligence(vision):
                simulation = self._strategic_simulation_engine(vision, screen_text, signal_payload, indicators)
                signal_payload.update(simulation)
                evolution = self._self_evolving_intelligence_engine(vision, screen_text, signal_payload, indicators)
                signal_payload.update(evolution)
                collective = self._collective_intelligence_ecosystem(vision, screen_text, signal_payload, indicators)
                signal_payload.update(collective)
                civilization = self._strategic_civilization_layer(vision, screen_text, signal_payload, indicators)
                signal_payload.update(civilization)
                synthetic = self._synthetic_economic_reality_layer(vision, screen_text, signal_payload, indicators)
                signal_payload.update(synthetic)
                multiverse = self._economic_multiverse_layer(vision, screen_text, signal_payload, indicators)
                signal_payload.update(multiverse)
                ontology = self._ontological_cognition_layer(vision, screen_text, signal_payload, indicators)
                signal_payload.update(ontology)
        self._remember_frame(vision, screen_text, signal_payload, indicators)
        self.frame_count += 1
        timestamp = _utc_now()
        self.last_processed_frame_timestamp = timestamp
        self.last_vision = vision
        self.last_error = None
        self._adapt_stream_interval(bool(vision.get("chart_detected")))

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
                cooldown_remaining = self._inference_cooldown_until - time.perf_counter()
                if cooldown_remaining > 0:
                    await asyncio.sleep(min(cooldown_remaining, self._adaptive_stream_interval))
                    continue

                frame = await asyncio.wait_for(self.next_signal(), timeout=self.inference_timeout_seconds)
                frame["type"] = "vision_stream_frame"
                if self._publish_frame is not None:
                    await self._publish_frame(self._compact_stream_frame(frame))
            except asyncio.CancelledError:
                raise
            except asyncio.TimeoutError:
                self.inference_timeout_count += 1
                self.last_error = f"Inference timeout after {self.inference_timeout_seconds:.1f}s"
                self.last_recovery_at = _utc_now()
                self._consecutive_empty_frames += 1
                self._adaptive_stream_interval = max(self._adaptive_stream_interval, min(1.5, self.stream_interval_seconds * 2.5))
                self._inference_cooldown_until = time.perf_counter() + min(2.0, self._adaptive_stream_interval)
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
                            "source_debug": {
                                **self.last_source_debug,
                                "performance_mode": self.performance_mode,
                                "backend_health": "recovering",
                                "recovery_reason": "inference_timeout",
                                "last_recovery_at": self.last_recovery_at,
                                "inference_timeout_count": self.inference_timeout_count,
                                "adaptive_interval_ms": round(self._adaptive_stream_interval * 1000, 1),
                            },
                            "error": self.last_error,
                        },
                    })
            except Exception as exc:
                self.last_error = str(exc)
                self._consecutive_empty_frames += 1
                self._adapt_stream_interval(False)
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
            await asyncio.sleep(max(0.01, self._adaptive_stream_interval - elapsed))

    def _compact_stream_frame(self, frame: Dict) -> Dict:
        signal_payload = frame.get("signal_payload") or frame.get("signal") or {}
        vision = frame.get("vision") or {}
        list_limit = 3 if self.performance_mode == "production" else 4 if self.performance_mode == "safe" else 6
        dict_limit = 18 if self.performance_mode == "production" else 24 if self.performance_mode == "safe" else 36
        max_depth = 2 if self.performance_mode in {"production", "safe"} else 3
        compact_signal = self._compact_for_stream(signal_payload, max_depth=max_depth, list_limit=list_limit, dict_limit=dict_limit)
        compact_vision = self._compact_for_stream({
            "chart_detected": vision.get("chart_detected"),
            "chart_area": vision.get("chart_area"),
            "detected_symbol": vision.get("detected_symbol"),
            "active_symbol": vision.get("active_symbol"),
            "timeframe": vision.get("timeframe"),
            "detected_amount": vision.get("detected_amount"),
            "ocr_confidence": vision.get("ocr_confidence"),
            "ocr_cached": vision.get("ocr_cached"),
            "ocr_engine": vision.get("ocr_engine"),
            "patterns": vision.get("patterns"),
            "support_levels": vision.get("support_levels"),
            "resistance_levels": vision.get("resistance_levels"),
            "source_debug": vision.get("source_debug"),
            "pipeline": vision.get("pipeline"),
            "context": None if self.performance_mode in {"production", "safe"} else vision.get("context"),
        }, max_depth=max_depth, list_limit=list_limit, dict_limit=dict_limit)
        return {
            "type": frame.get("type"),
            "timestamp": frame.get("timestamp"),
            "source": frame.get("source"),
            "symbol": frame.get("symbol"),
            "timeframe": frame.get("timeframe"),
            "signal_payload": compact_signal,
            "signal": compact_signal,
            "indicators": self._compact_for_stream(frame.get("indicators") or {}, max_depth=2, list_limit=list_limit, dict_limit=24),
            "vision": compact_vision,
            "stream_debug": {
                "compacted": True,
                "signal_keys": len(signal_payload) if isinstance(signal_payload, dict) else 0,
                "vision_keys": len(vision) if isinstance(vision, dict) else 0,
                "performance_mode": self.performance_mode,
                "skipped_frame_count": self.skipped_frame_count,
                "dropped_frame_count": self.dropped_frame_count,
            },
        }

    def _compact_for_stream(self, value: Any, max_depth: int = 3, list_limit: int = 6, dict_limit: int = 36, depth: int = 0) -> Any:
        if value is None or isinstance(value, (bool, int, float)):
            return value
        if isinstance(value, str):
            return value if len(value) <= 220 else f"{value[:217]}..."
        if isinstance(value, tuple):
            value = list(value)
        if isinstance(value, list):
            if depth >= max_depth:
                return {"truncated": True, "count": len(value)}
            return [self._compact_for_stream(item, max_depth, list_limit, dict_limit, depth + 1) for item in value[:list_limit]]
        if isinstance(value, dict):
            if depth >= max_depth:
                return {"truncated": True, "keys": len(value)}
            items = value.items()
            if depth > 0:
                items = list(items)[:dict_limit]
            return {
                str(key): self._compact_for_stream(item, max_depth, list_limit, dict_limit, depth + 1)
                for key, item in items
            }
        return str(value)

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
        source_changed = source_key != self._last_source_key
        if source_key != self._last_source_key:
            self._last_source_key = source_key
            self._last_source_change_at = _utc_now()
            self._last_text_fields = None
            self._last_chart_area = None
            self._last_chart_source_key = None
            self._last_frame_signature = None
            self._roi_reuse_count = 0

        activity_score = self._frame_activity_score(frame)
        skip_reason = self._frame_skip_reason(activity_score, source_changed)
        if skip_reason and self.last_vision:
            self.skipped_frame_count += 1
            self.dropped_frame_count += 1
            screen_text = dict(self._last_text_fields or {})
            screen_text["cached"] = True
            screen_text["source_key"] = source_key
            self.ocr_latency_ms = 0.0
            self.yolo_latency_ms = 0.0
            return self._cached_vision_for_skipped_frame(skip_reason, activity_score), screen_text

        ocr_interval = self._effective_ocr_interval()
        should_ocr = (
            self._last_text_fields is None
            or self._last_text_source_key != source_key
            or self.frame_count % ocr_interval == 0
        )

        if should_ocr:
            ocr_started = time.perf_counter()
            screen_text = self._detect_text_fields(frame, capture_info)
            self.ocr_latency_ms = round((time.perf_counter() - ocr_started) * 1000, 1)
            self._last_text_fields = screen_text
            self._last_text_source_key = source_key
        else:
            screen_text = dict(self._last_text_fields or {})
            screen_text["cached"] = True
            self.ocr_latency_ms = 0.0

        screen_text["source_key"] = source_key
        vision = self._extract_vision_features(frame, screen_text)
        return vision, screen_text

    def _frame_activity_score(self, frame) -> Optional[float]:
        opencv = _ensure_cv2()
        numpy = _ensure_numpy()
        if frame is None or opencv is None or numpy is None:
            self._last_activity_score = None
            return None

        try:
            sample = opencv.resize(frame, (32, 18), interpolation=opencv.INTER_AREA)
            if len(sample.shape) == 3:
                sample = opencv.cvtColor(sample, opencv.COLOR_BGR2GRAY)
            signature = sample.astype("float32")
            if self._last_frame_signature is None:
                score = 999.0
            else:
                score = float(numpy.mean(numpy.abs(signature - self._last_frame_signature)))
            self._last_frame_signature = signature
            self._last_activity_score = round(score, 3)

            if score < self.frame_activity_threshold:
                self._consecutive_inactive_frames += 1
                self.inactive_frame_count += 1
            else:
                self._consecutive_inactive_frames = 0
                self._last_active_frame_at = time.perf_counter()
            return self._last_activity_score
        except Exception:
            self._last_activity_score = None
            return None

    def _frame_skip_reason(self, activity_score: Optional[float], source_changed: bool) -> Optional[str]:
        if not self.adaptive_frame_skip or source_changed or not self.last_vision:
            return None
        if activity_score is None or activity_score >= self.frame_activity_threshold:
            return None

        slow_pipeline = (self.processing_latency_ms or 0) > self.max_processing_latency_ms
        if slow_pipeline and self.frame_count % 2 != 0:
            return "slow_inference_backpressure"

        if self.idle_mode_enabled and self._in_idle_mode():
            interval = self._effective_skip_interval()
            if self.frame_count % interval != 0:
                return "idle_inactive_frame"
        return None

    def _cached_vision_for_skipped_frame(self, reason: str, activity_score: Optional[float]) -> Dict:
        vision = dict(self.last_vision or {})
        pipeline = {
            **(self._last_pipeline or {}),
            "frame_skipped": True,
            "skip_reason": reason,
            "frame_activity_score": activity_score,
            "idle_mode": self._in_idle_mode(),
            "skipped_frame_count": self.skipped_frame_count,
            "dropped_frame_count": self.dropped_frame_count,
            "inactive_frame_count": self.inactive_frame_count,
            "frame_queue_depth": 0,
            "performance_mode": self.performance_mode,
            "yolo_skipped": True,
            "ocr_cached": True,
        }
        self._last_pipeline = pipeline
        vision["pipeline"] = pipeline
        vision["frame_count"] = self.frame_count
        vision["ocr_cached"] = True
        vision["debug"] = {
            **(vision.get("debug") or {}),
            "active_inference_path": "cached-skip",
            "skip_reason": reason,
            "frame_activity_score": activity_score,
        }
        return vision

    def _effective_skip_interval(self) -> int:
        base = {"production": 6, "safe": 5, "balanced": 4, "full": 3}.get(self.performance_mode, 4)
        if (self.processing_latency_ms or 0) > self.max_processing_latency_ms:
            return max(2, base - 2)
        return base

    def _effective_ocr_interval(self) -> int:
        interval = self.ocr_interval_frames
        if self._in_idle_mode():
            interval *= 3
        if (self.processing_latency_ms or 0) > self.max_processing_latency_ms:
            interval *= 2
        return max(1, interval)

    def _effective_yolo_interval(self) -> int:
        interval = self.yolo_interval_frames
        if self._in_idle_mode():
            interval *= 2
        if (self.processing_latency_ms or 0) > self.max_processing_latency_ms:
            interval *= 2
        return max(1, interval)

    def _in_idle_mode(self) -> bool:
        return self.idle_mode_enabled and self._consecutive_inactive_frames >= self.idle_after_frames

    def _should_run_meta_intelligence(self, vision: Dict) -> bool:
        if self.performance_mode in {"production", "safe"}:
            return False
        pipeline = vision.get("pipeline") or {}
        if pipeline.get("frame_skipped") or self._in_idle_mode():
            return False
        return True

    def _should_run_deep_intelligence(self, vision: Dict) -> bool:
        if self.performance_mode != "full":
            return False
        pipeline = vision.get("pipeline") or {}
        if pipeline.get("frame_skipped") or self._in_idle_mode():
            return False
        return True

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
                capture_started = time.perf_counter()
                shot = screen.grab(source["bbox"])
                frame = numpy.array(shot)
                if opencv is not None:
                    frame = opencv.cvtColor(frame, opencv.COLOR_BGRA2BGR)
                self.capture_latency_ms = round((time.perf_counter() - capture_started) * 1000, 1)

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
                    "capture_latency_ms": self.capture_latency_ms,
                    "ocr_latency_ms": self.ocr_latency_ms,
                    "yolo_latency_ms": self.yolo_latency_ms,
                    "adaptive_interval_ms": round(self._adaptive_stream_interval * 1000, 1),
                    "performance_mode": self.performance_mode,
                    "idle_mode": self._in_idle_mode(),
                    "frame_activity_score": self._last_activity_score,
                    "dropped_frame_count": self.dropped_frame_count,
                    "skipped_frame_count": self.skipped_frame_count,
                    "inactive_frame_count": self.inactive_frame_count,
                    "frame_queue_depth": 0,
                    "frame_skip_reason": self._last_pipeline.get("skip_reason"),
                    "frame_count": self.frame_count,
                    "source_changed_at": self._last_source_change_at,
                    "backend_health": "healthy",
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
                    if time.perf_counter() - self._last_good_window_source_at > 2.0:
                        self._last_good_window_source = None
                        return self._monitor_capture_source(screen, foreground, active_title, "overlay_active_no_fresh_window")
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

        return self._monitor_capture_source(screen, foreground, active_title, "active_monitor_fallback")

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
        self._last_good_window_source_at = time.perf_counter()
        return source

    def _monitor_capture_source(self, screen, foreground: Optional[Dict], active_title: Optional[str], reason: str) -> Dict:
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
            "capture_reason": reason,
            "active_window_title": active_title,
            "captured_window_title": active_title,
            "monitor_source": self._monitor_label_for_rect(screen, bbox),
            "source_key": f"monitor:{bbox}:{active_title}",
        }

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
        source_key = text_fields.get("source_key") or "screen"
        chart_area, roi_reused = self._chart_region_for_frame(frame, source_key)
        candles = self._detect_candles(frame, chart_area)
        chart_area = self._refine_chart_area(chart_area, candles, width, height)
        chart_crop = self._crop(frame, chart_area)
        gray = opencv.cvtColor(chart_crop, opencv.COLOR_BGR2GRAY)
        edges = opencv.Canny(gray, 60, 150)
        edge_density = float(numpy.mean(edges > 0)) if edges.size else 0.0
        color_bias = self._candle_color_bias(candles)
        trend_direction, trend_strength = self._trend_from_candles(candles, chart_area)
        price_mapper = self._price_mapper(text_fields.get("price_labels") or [], chart_area)
        support_levels, resistance_levels = self._support_resistance_from_candles(candles, price_mapper)
        liquidity_zones = self._liquidity_zones_from_candles(candles, price_mapper)
        last_price = self._last_price_from_candles(candles, price_mapper)
        atr = self._atr_from_candles(candles, price_mapper)
        trend_intelligence = self._trend_intelligence(candles, chart_area)

        yolo_detections = self._run_yolo(frame, chart_area)
        candle_patterns = self._detect_patterns_from_candles(candles, trend_direction)
        patterns = list(dict.fromkeys(yolo_detections + candle_patterns))
        chart_detected = bool(
            chart_area.get("confidence", 0) >= 0.42
            and (len(candles) >= 8 or (edge_density >= 0.03 and yolo_detections))
        )

        ocr_tokens = text_fields.get("tokens") or []
        ocr_confidence = self._average_ocr_confidence(ocr_tokens)
        self._last_pipeline = {
            "roi_reused": roi_reused,
            "roi_reuse_count": self._roi_reuse_count,
            "yolo_latency_ms": self.yolo_latency_ms,
            "yolo_skipped": self._last_yolo_skipped,
            "yolo_device": "cuda" if self._gpu_available() else "cpu",
            "model_warmed": self._model_warmed,
            "frame_skipped": False,
            "skip_reason": None,
            "frame_activity_score": self._last_activity_score,
            "idle_mode": self._in_idle_mode(),
            "skipped_frame_count": self.skipped_frame_count,
            "dropped_frame_count": self.dropped_frame_count,
            "inactive_frame_count": self.inactive_frame_count,
            "frame_queue_depth": 0,
            "performance_mode": self.performance_mode,
            "ocr_cached": bool(text_fields.get("cached")),
            "effective_ocr_interval": self._effective_ocr_interval(),
            "effective_yolo_interval": self._effective_yolo_interval(),
        }

        return {
            "summary": self._vision_summary(chart_detected, candles, trend_direction),
            "chart_detected": chart_detected,
            "chart_area": chart_area,
            "patterns": patterns,
            "yolo_detections": yolo_detections,
            "yolo_active": bool(yolo_detections),
            "yolo_available": not self._yolo_unavailable and self._resolve_model_path() is not None,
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
            "liquidity_zones": liquidity_zones,
            "trendlines": [
                {
                    "slope": round(self._screen_slope_from_candles(candles), 4),
                    "direction": trend_direction,
                    "confidence": trend_intelligence.get("trendline_confidence"),
                }
            ],
            "trend_direction": trend_direction,
            "trend_strength": round(trend_strength, 1),
            "trend_intelligence": trend_intelligence,
            "last_price": last_price,
            "atr": atr,
            "price_axis_detected": bool(price_mapper),
            "price_labels": text_fields.get("price_labels") or [],
            "ocr_confidence": ocr_confidence,
            "timeframe": text_fields.get("timeframe"),
            "frame_count": self.frame_count,
            "pipeline": self._last_pipeline,
            "frame": {"width": width, "height": height},
            "debug": {
                "edge_density": round(edge_density, 4),
                "chart_region_confidence": chart_area.get("confidence", 0),
                "ocr_tokens": len(ocr_tokens),
                "ocr_boxes": ocr_tokens[:40],
                "yolo_detections": yolo_detections,
                "active_inference_path": "roi-yolo-opencv-ocr" if yolo_detections else "roi-opencv-ocr",
                "confidence_heatmap": self._confidence_heatmap(chart_area, candles, edge_density, ocr_confidence),
            },
        }

    @staticmethod
    def _refine_chart_area(chart_area: Dict, candles: List[Dict], frame_width: int, frame_height: int) -> Dict:
        if len(candles) < 6:
            return chart_area
        xs = [candle["x"] for candle in candles] + [candle["x"] + candle["width"] for candle in candles]
        ys = [candle["top"] for candle in candles] + [candle["bottom"] for candle in candles]
        pad_x = max(28, int(chart_area.get("width", frame_width) * 0.04))
        pad_y = max(24, int(chart_area.get("height", frame_height) * 0.08))
        left = max(0, min(xs) - pad_x)
        top = max(0, min(ys) - pad_y)
        right = min(frame_width, max(xs) + pad_x + int(chart_area.get("width", frame_width) * 0.08))
        bottom = min(frame_height, max(ys) + pad_y)
        width = max(1, right - left)
        height = max(1, bottom - top)
        if width < frame_width * 0.18 or height < frame_height * 0.18:
            return chart_area
        return {
            **chart_area,
            "x": int(left),
            "y": int(top),
            "width": int(width),
            "height": int(height),
            "refined": True,
        }

    def _chart_region_for_frame(self, frame, source_key: str) -> Tuple[Dict, bool]:
        can_reuse = (
            self._last_chart_area is not None
            and self._last_chart_source_key == source_key
            and self._roi_reuse_count < 8
            and self.frame_count % 10 != 0
        )
        if can_reuse:
            self._roi_reuse_count += 1
            return dict(self._last_chart_area), True

        chart_area = self._detect_chart_region(frame)
        self._last_chart_area = dict(chart_area)
        self._last_chart_source_key = source_key
        self._roi_reuse_count = 0
        return chart_area, False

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
                probe_left = max(0, x - 2)
                probe_right = min(cw, x + w + 2)
                probe_top = max(0, y - max(8, h * 3))
                probe_bottom = min(ch, y + h + max(8, h * 3))
                probe = mask[probe_top:probe_bottom, probe_left:probe_right]
                nonzero = numpy.argwhere(probe > 0)
                wick_top = y
                wick_bottom = y + h
                if nonzero.size:
                    wick_top = probe_top + int(nonzero[:, 0].min())
                    wick_bottom = probe_top + int(nonzero[:, 0].max())
                abs_x = int(chart_area["x"] + x)
                abs_y = int(chart_area["y"] + y)
                abs_wick_top = int(chart_area["y"] + wick_top)
                abs_wick_bottom = int(chart_area["y"] + wick_bottom)
                close_y = abs_y if color == "green" else abs_y + h
                candles.append({
                    "x": abs_x,
                    "y": abs_y,
                    "width": int(w),
                    "height": int(h),
                    "top": abs_wick_top,
                    "bottom": abs_wick_bottom,
                    "body_top": abs_y,
                    "body_bottom": abs_y + int(h),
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
    def _candle_metrics(candle: Dict) -> Dict:
        top = float(candle.get("top", candle.get("y", 0)))
        bottom = float(candle.get("bottom", top + candle.get("height", 0)))
        height = max(1.0, bottom - top)
        body = max(1.0, float(candle.get("height", height)))
        upper = max(0.0, float(candle.get("body_top", top)) - top)
        lower = max(0.0, bottom - float(candle.get("body_bottom", bottom)))
        return {
            "body": body,
            "range": height,
            "upper_wick": upper,
            "lower_wick": lower,
            "body_ratio": body / height,
            "upper_ratio": upper / height,
            "lower_ratio": lower / height,
        }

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

    def _trend_intelligence(self, candles: List[Dict], chart_area: Dict) -> Dict:
        if len(candles) < 8:
            return {
                "short_trend": "UNKNOWN",
                "long_trend": "UNKNOWN",
                "momentum_strength": 0.0,
                "reversal_probability": 0.0,
                "breakout_probability": 0.0,
                "volatility_score": 0.0,
                "trendline_confidence": 0.0,
            }

        short_direction, short_strength = self._trend_from_candles(candles[-24:], chart_area)
        long_direction, long_strength = self._trend_from_candles(candles[-120:], chart_area)
        ranges = [self._candle_metrics(candle)["range"] for candle in candles[-40:]]
        avg_range = sum(ranges) / max(1, len(ranges))
        volatility = min(100.0, avg_range / max(1, chart_area.get("height", 1)) * 900)
        recent_patterns = [pattern.lower() for pattern in self._detect_patterns_from_candles(candles, short_direction)]
        reversal_probability = min(
            95.0,
            (35.0 if short_direction != long_direction and long_direction != "sideways" else 8.0)
            + (18.0 if any("engulfing" in pattern or "star" in pattern or "hammer" in pattern for pattern in recent_patterns) else 0.0)
            + min(22.0, volatility * 0.22),
        )
        breakout_probability = min(
            95.0,
            (28.0 if any("breakout" in pattern or "breakdown" in pattern for pattern in recent_patterns) else 8.0)
            + min(40.0, short_strength * 0.45)
            + min(18.0, abs(self._candle_color_bias(candles[-24:])) * 18.0),
        )
        trendline_confidence = min(96.0, 20.0 + min(42.0, long_strength * 0.42) + min(28.0, len(candles) * 0.22))
        return {
            "short_trend": short_direction.upper() if short_direction != "sideways" else "SIDEWAYS",
            "long_trend": long_direction.upper() if long_direction != "sideways" else "SIDEWAYS",
            "momentum_strength": round(short_strength, 1),
            "reversal_probability": round(reversal_probability, 1),
            "breakout_probability": round(breakout_probability, 1),
            "volatility_score": round(volatility, 1),
            "trendline_confidence": round(trendline_confidence, 1),
        }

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

    def _liquidity_zones_from_candles(self, candles: List[Dict], price_mapper) -> List[Dict]:
        numpy = _ensure_numpy()
        if price_mapper is None or numpy is None or len(candles) < 12:
            return []
        points = []
        for candle in candles[-140:]:
            points.extend([candle["top"], candle["bottom"], candle["close_y"]])
        if not points:
            return []
        bins = max(8, min(24, len(points) // 10))
        hist, edges = numpy.histogram(numpy.array(points, dtype=float), bins=bins)
        zones = []
        threshold = max(3, float(hist.max()) * 0.45)
        for index, count in enumerate(hist):
            if count < threshold:
                continue
            y1 = float(edges[index])
            y2 = float(edges[index + 1])
            center = (y1 + y2) / 2
            zones.append({
                "price": price_mapper(center),
                "top": price_mapper(min(y1, y2)),
                "bottom": price_mapper(max(y1, y2)),
                "strength": round(min(100.0, (float(count) / max(1.0, float(hist.max()))) * 100), 1),
                "touches": int(count),
            })
        zones.sort(key=lambda zone: zone["strength"], reverse=True)
        return zones[:4]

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
        if len(candles) < 5:
            return []
        patterns: List[str] = []
        last = candles[-1]
        prev = candles[-2]
        third = candles[-3]
        sample = candles[-24:]
        median_body = sorted(candle["height"] for candle in sample)[len(sample) // 2]
        last_m = self._candle_metrics(last)
        prev_m = self._candle_metrics(prev)
        third_m = self._candle_metrics(third)
        strong_body = last_m["body"] >= max(5, median_body * 0.82)

        if (
            last["color"] == "green"
            and prev["color"] == "red"
            and strong_body
            and last["height"] >= prev["height"] * 1.22
            and last["top"] <= prev["top"] + max(3, prev["height"] * 0.18)
            and last["bottom"] >= prev["bottom"] - max(3, prev["height"] * 0.18)
        ):
            patterns.append("Bullish Engulfing")
        if (
            last["color"] == "red"
            and prev["color"] == "green"
            and strong_body
            and last["height"] >= prev["height"] * 1.22
            and last["top"] <= prev["top"] + max(3, prev["height"] * 0.18)
            and last["bottom"] >= prev["bottom"] - max(3, prev["height"] * 0.18)
        ):
            patterns.append("Bearish Engulfing")
        if last["height"] <= max(4, median_body * 0.38):
            patterns.append("Doji Compression")
        if last["color"] == "green" and last_m["lower_ratio"] >= 0.42 and last_m["upper_ratio"] <= 0.22:
            patterns.append("Hammer")
        if last["color"] == "red" and last_m["upper_ratio"] >= 0.42 and last_m["lower_ratio"] <= 0.22:
            patterns.append("Shooting Star")
        if (
            third["color"] == "red"
            and last["color"] == "green"
            and prev_m["body_ratio"] <= 0.42
            and third_m["body"] >= median_body * 0.75
            and last_m["body"] >= median_body * 0.75
        ):
            patterns.append("Morning Star")
        if (
            third["color"] == "green"
            and last["color"] == "red"
            and prev_m["body_ratio"] <= 0.42
            and third_m["body"] >= median_body * 0.75
            and last_m["body"] >= median_body * 0.75
        ):
            patterns.append("Evening Star")
        if trend_direction == "up":
            recent_lows = [candle["bottom"] for candle in candles[-8:]]
            if len(recent_lows) >= 4 and recent_lows[-1] <= max(recent_lows[:-1]):
                patterns.append("Higher Low")
        elif trend_direction == "down":
            recent_highs = [candle["top"] for candle in candles[-8:]]
            if len(recent_highs) >= 4 and recent_highs[-1] >= min(recent_highs[:-1]):
                patterns.append("Lower High")

        recent = candles[-8:]
        prior = candles[-28:-8] if len(candles) >= 28 else candles[:-8]
        if prior and recent:
            recent_high = min(candle["top"] for candle in recent)
            prior_high = min(candle["top"] for candle in prior)
            recent_low = max(candle["bottom"] for candle in recent)
            prior_low = max(candle["bottom"] for candle in prior)
            avg_body = sum(candle["height"] for candle in recent) / max(1, len(recent))
            if recent_high < prior_high - max(2, avg_body * 0.25):
                patterns.append("Bullish Breakout")
            if recent_low > prior_low + max(2, avg_body * 0.25):
                patterns.append("Bearish Breakdown")
            compression = avg_body < max(4, median_body * 0.72)
            if compression and abs(recent_high - prior_high) < max(6, median_body * 0.7):
                patterns.append("Volatility Compression")

        return list(dict.fromkeys(patterns))[:5]

    @staticmethod
    def _confidence_heatmap(chart_area: Dict, candles: List[Dict], edge_density: float, ocr_confidence: Optional[float]) -> Dict:
        candle_score = min(100.0, len(candles) * 2.8)
        region_score = float(chart_area.get("confidence") or 0) * 100
        edge_score = min(100.0, edge_density * 2200)
        ocr_score = ocr_confidence if ocr_confidence is not None else 0.0
        return {
            "region": round(region_score, 1),
            "candles": round(candle_score, 1),
            "edges": round(edge_score, 1),
            "ocr": round(ocr_score, 1),
            "overall": round((region_score * 0.35) + (candle_score * 0.35) + (edge_score * 0.15) + (ocr_score * 0.15), 1),
        }

    def _strategy_profile(self) -> Dict:
        return STRATEGY_PROFILES.get(self.strategy_mode, STRATEGY_PROFILES["scalping"])

    def _timeframe_bucket(self, timeframe: Optional[str]) -> str:
        if not timeframe:
            return "1m"
        tf = str(timeframe).lower()
        order = TIMEFRAME_ORDER.get(tf, 1)
        if order <= 1:
            return "1m"
        if order == 2:
            return "5m"
        if order == 3:
            return "15m"
        return "1h"

    def _build_context_snapshot(self, vision: Dict, screen_text: Dict) -> Dict:
        trend = vision.get("trend_intelligence") or {}
        timeframe = self._timeframe_bucket(screen_text.get("timeframe") or vision.get("timeframe"))
        current_direction = trend.get("short_trend") or str(vision.get("trend_direction") or "sideways").upper()
        current = {
            "timeframe": timeframe,
            "direction": current_direction,
            "long_direction": trend.get("long_trend") or current_direction,
            "strength": _safe_float(trend.get("momentum_strength"), vision.get("trend_strength") or 0) or 0,
            "volatility": _safe_float(trend.get("volatility_score"), 0) or 0,
            "timestamp": _utc_now(),
            "frame": self.frame_count,
        }
        self._timeframe_memory[timeframe] = current
        inferred = self._infer_missing_timeframes(current)
        timeframes = {**inferred, **self._timeframe_memory}
        alignment = self._timeframe_alignment(timeframes)
        regime = self._market_regime(vision, trend, alignment)
        session = self._market_session(screen_text.get("symbol") or vision.get("detected_symbol"))
        persistence = self._signal_persistence_context()
        memory = self._memory_context(vision)
        learning = self._learning_dashboard()
        return {
            "strategy_mode": self.strategy_mode,
            "strategy_name": self._strategy_profile().get("name"),
            "timeframes": timeframes,
            "timeframe_alignment": alignment,
            "market_regime": regime,
            "market_session": session,
            "signal_persistence": persistence,
            "memory": memory,
            "learning": learning,
            "calibration": self._adaptive_calibration(learning, regime, alignment, session),
        }

    def _infer_missing_timeframes(self, current: Dict) -> Dict:
        buckets = ["1m", "5m", "15m", "1h"]
        current_order = TIMEFRAME_ORDER.get(current.get("timeframe", "1m"), 1)
        inferred = {}
        for bucket in buckets:
            if bucket == current.get("timeframe") or bucket in self._timeframe_memory:
                continue
            bucket_order = TIMEFRAME_ORDER.get(bucket, 1)
            strength_scale = 0.78 if bucket_order > current_order else 0.9
            inferred[bucket] = {
                **current,
                "timeframe": bucket,
                "strength": round(float(current.get("strength") or 0) * strength_scale, 1),
                "inferred": True,
            }
        return inferred

    @staticmethod
    def _timeframe_alignment(timeframes: Dict[str, Dict]) -> Dict:
        ordered = ["1m", "5m", "15m", "1h"]
        directions = {tf: str(timeframes.get(tf, {}).get("direction") or "UNKNOWN").upper() for tf in ordered}
        active = [direction for direction in directions.values() if direction not in {"UNKNOWN", "SIDEWAYS"}]
        if not active:
            return {"score": 50.0, "state": "neutral", "directions": directions, "agreement": 0}
        bullish = sum(1 for direction in active if direction == "UP")
        bearish = sum(1 for direction in active if direction == "DOWN")
        majority = "UP" if bullish >= bearish else "DOWN"
        agreement = max(bullish, bearish)
        score = 50.0 + ((agreement / max(1, len(active))) - 0.5) * 90.0
        if bullish and bearish:
            state = "conflict"
            score -= 18.0
        elif agreement >= 3:
            state = "aligned"
        else:
            state = "partial"
        return {
            "score": round(max(0.0, min(100.0, score)), 1),
            "state": state,
            "majority": majority,
            "directions": directions,
            "agreement": agreement,
        }

    def _market_regime(self, vision: Dict, trend: Dict, alignment: Dict) -> Dict:
        volatility = _safe_float(trend.get("volatility_score"), 0) or 0
        breakout = _safe_float(trend.get("breakout_probability"), 0) or 0
        reversal = _safe_float(trend.get("reversal_probability"), 0) or 0
        trend_strength = _safe_float(vision.get("trend_strength"), 0) or 0
        if breakout >= 64:
            regime = "breakout"
        elif reversal >= 58:
            regime = "reversal"
        elif volatility >= 72:
            regime = "high_volatility"
        elif volatility <= 20 and trend_strength < 14:
            regime = "low_volatility"
        elif trend_strength >= 24 and alignment.get("state") in {"aligned", "partial"}:
            regime = "trending"
        else:
            regime = "ranging"
        return {
            "type": regime,
            "volatility": round(volatility, 1),
            "breakout_probability": round(breakout, 1),
            "reversal_probability": round(reversal, 1),
            "trend_strength": round(trend_strength, 1),
        }

    @staticmethod
    def _market_session(symbol: Optional[str]) -> Dict:
        now = datetime.now().astimezone()
        minutes = now.hour * 60 + now.minute
        text = str(symbol or "").upper()
        if text.endswith(".NS") or text in {"NIFTY", "BANKNIFTY"}:
            open_minute = 9 * 60 + 15
            close_minute = 15 * 60 + 30
        else:
            open_minute = 0
            close_minute = 24 * 60 - 1
        if minutes < open_minute or minutes > close_minute:
            phase = "closed"
            liquidity = "low"
        elif minutes - open_minute <= 35:
            phase = "market_open"
            liquidity = "high"
        elif close_minute - minutes <= 35:
            phase = "market_close"
            liquidity = "high"
        else:
            phase = "regular"
            liquidity = "normal"
        return {"phase": phase, "liquidity": liquidity, "local_time": now.strftime("%H:%M")}

    def _signal_persistence_context(self) -> Dict:
        recent = list(self._signal_memory)[-12:]
        if not recent:
            return {"current": None, "persistence_frames": 0, "flip_risk": 0.0, "duplicate_recent": False}
        last_signal = recent[-1].get("signal")
        persistence = 0
        for item in reversed(recent):
            if item.get("signal") == last_signal:
                persistence += 1
            else:
                break
        flips = sum(1 for left, right in zip(recent, recent[1:]) if left.get("signal") != right.get("signal"))
        return {
            "current": last_signal,
            "persistence_frames": persistence,
            "flip_risk": round(min(100.0, flips * 18.0), 1),
            "duplicate_recent": persistence >= 3,
        }

    def _memory_context(self, vision: Dict) -> Dict:
        patterns = [item.get("pattern") for item in list(self._pattern_memory)[-8:] if item.get("pattern")]
        zones = list(self._zone_memory)[-6:]
        failed = list(self._failed_breakout_zones)[-4:]
        return {
            "recent_patterns": patterns[-5:],
            "recent_zones": zones[-4:],
            "failed_breakout_zones": failed,
            "similar_zone_seen": self._similar_zone_seen(vision.get("liquidity_zones") or []),
        }

    def _learning_dashboard(self) -> Dict:
        outcomes = list(self._outcome_memory)
        total = len(outcomes)
        wins = sum(1 for item in outcomes if item.get("win"))
        false_positives = sum(1 for item in outcomes if item.get("classification") in {"false_breakout", "premature_reversal", "weak_prediction"})
        avg_profit = sum(_safe_float(item.get("profit_pct"), 0) or 0 for item in outcomes) / max(1, total)
        confidence_errors = [
            abs((_safe_float(item.get("entry_confidence"), 50) or 50) - (100 if item.get("win") else 0))
            for item in outcomes
        ]
        confidence_accuracy = max(0.0, 100.0 - (sum(confidence_errors) / max(1, len(confidence_errors))))
        return {
            "total_signals": total,
            "open_trades": len(self._open_trades),
            "win_rate": round((wins / max(1, total)) * 100, 1),
            "average_profit_pct": round(avg_profit, 3),
            "false_positive_rate": round((false_positives / max(1, total)) * 100, 1),
            "confidence_accuracy": round(confidence_accuracy, 1),
            "strategy_performance": self._performance_by_key("strategy", outcomes),
            "regime_performance": self._performance_by_key("regime", outcomes),
            "session_performance": self._performance_by_key("session", outcomes),
            "timeframe_performance": self._performance_by_key("timeframe", outcomes),
            "recent_outcomes": outcomes[-12:],
            "learning_events": list(self._learning_events)[-10:],
            "reliability_evolution": [
                {
                    "frame": item.get("frame"),
                    "confidence": item.get("entry_confidence"),
                    "profit_pct": item.get("profit_pct"),
                    "classification": item.get("classification"),
                }
                for item in outcomes[-20:]
            ],
        }

    @staticmethod
    def _performance_by_key(key: str, outcomes: List[Dict]) -> Dict:
        buckets: Dict[str, List[Dict]] = {}
        for item in outcomes:
            value = str(item.get(key) or "unknown")
            buckets.setdefault(value, []).append(item)
        summary = {}
        for value, items in buckets.items():
            wins = sum(1 for item in items if item.get("win"))
            profits = [_safe_float(item.get("profit_pct"), 0) or 0 for item in items]
            false_positive = sum(1 for item in items if item.get("classification") in {"false_breakout", "premature_reversal", "weak_prediction"})
            equity = 0.0
            peak = 0.0
            drawdown = 0.0
            for profit in profits:
                equity += profit
                peak = max(peak, equity)
                drawdown = min(drawdown, equity - peak)
            summary[value] = {
                "signals": len(items),
                "win_rate": round((wins / max(1, len(items))) * 100, 1),
                "average_profit_pct": round(sum(profits) / max(1, len(profits)), 3),
                "drawdown_pct": round(drawdown, 3),
                "false_positive_rate": round((false_positive / max(1, len(items))) * 100, 1),
                "reliability": round(sum(_safe_float(item.get("entry_reliability"), 0) or 0 for item in items) / max(1, len(items)), 1),
            }
        return summary

    def _adaptive_calibration(self, learning: Dict, regime: Dict, alignment: Dict, session: Dict) -> Dict:
        if int(learning.get("total_signals") or 0) < 5:
            return {
                "confidence_multiplier": 1.0,
                "threshold_adjustment": 0.0,
                "weights": {
                    "candle": 1.0,
                    "trend": 1.0,
                    "breakout": 1.0,
                    "ocr": 1.0,
                    "volatility_impact": 1.0,
                    "timeframe": 1.0,
                },
                "basis": {
                    "strategy_win_rate": None,
                    "regime_win_rate": None,
                    "session_win_rate": None,
                    "false_positive_rate": None,
                },
            }
        regime_key = str(regime.get("type") or "unknown")
        strategy_key = self.strategy_mode
        session_key = str(session.get("phase") or "unknown")
        regime_perf = (learning.get("regime_performance") or {}).get(regime_key, {})
        strategy_perf = (learning.get("strategy_performance") or {}).get(strategy_key, {})
        session_perf = (learning.get("session_performance") or {}).get(session_key, {})
        win_rate = _safe_float(strategy_perf.get("win_rate"), learning.get("win_rate") or 50) or 50
        regime_win = _safe_float(regime_perf.get("win_rate"), win_rate) or win_rate
        session_win = _safe_float(session_perf.get("win_rate"), win_rate) or win_rate
        false_rate = _safe_float(regime_perf.get("false_positive_rate"), learning.get("false_positive_rate") or 0) or 0
        confidence_multiplier = 1.0 + max(-0.12, min(0.10, (win_rate - 50.0) / 420.0))
        threshold_adjustment = max(-4.0, min(8.0, (50.0 - regime_win) / 8.0 + false_rate / 18.0))
        if session_win < 42:
            threshold_adjustment += 3.0
        weights = {
            "candle": 1.0,
            "trend": 1.0,
            "breakout": 1.0,
            "ocr": 1.0,
            "volatility_impact": 1.0,
            "timeframe": 1.0,
        }
        if regime_key == "ranging" and false_rate >= 35:
            weights["breakout"] = 0.72
            weights["trend"] = 0.9
            weights["volatility_impact"] = 1.18
        if regime_key == "trending" and regime_win >= 55:
            weights["trend"] = 1.16
            weights["timeframe"] = 1.12
        if alignment.get("state") == "conflict":
            weights["timeframe"] = 1.25
        if learning.get("confidence_accuracy", 100) < 58:
            confidence_multiplier -= 0.06
        return {
            "confidence_multiplier": round(max(0.82, min(1.14, confidence_multiplier)), 3),
            "threshold_adjustment": round(threshold_adjustment, 2),
            "weights": weights,
            "basis": {
                "strategy_win_rate": round(win_rate, 1),
                "regime_win_rate": round(regime_win, 1),
                "session_win_rate": round(session_win, 1),
                "false_positive_rate": round(false_rate, 1),
            },
        }

    def _similar_zone_seen(self, zones: List[Dict]) -> bool:
        if not zones or not self._zone_memory:
            return False
        recent_prices = [_safe_float(zone.get("price")) for zone in self._zone_memory]
        for zone in zones:
            price = _safe_float(zone.get("price"))
            if price is None:
                continue
            if any(existing is not None and abs(price - existing) <= max(0.0001, abs(existing) * 0.0015) for existing in recent_prices):
                return True
        return False

    @staticmethod
    def _vision_summary(chart_detected: bool, candles: List[Dict], trend_direction: str) -> str:
        if not chart_detected:
            return "No active candlestick chart detected in the captured screen region"
        return f"Detected {len(candles)} candle bodies from the active screen; visual trend is {trend_direction}"

    def _run_yolo(self, frame, chart_area: Optional[Dict] = None) -> List[str]:
        self.model_path = self._resolve_model_path()
        effective_interval = self._effective_yolo_interval()
        if self._yolo_unavailable:
            self.yolo_latency_ms = None
            self._last_yolo_skipped = False
            return []
        yolo_cls = _ensure_yolo()
        if yolo_cls is None or self.model_path is None:
            self._model = None
            self._model_signature = None
            self._last_yolo_detections = []
            self.yolo_latency_ms = None
            self._last_yolo_skipped = False
            if yolo_cls is None:
                self._yolo_unavailable = True
            return []
        if self.frame_count % effective_interval != 0 and self._last_yolo_detections:
            self.yolo_latency_ms = 0.0
            self._last_yolo_skipped = True
            return self._last_yolo_detections
        try:
            self._last_yolo_skipped = False
            model_signature = self._model_file_signature(self.model_path)
            if self._model is None or self._model_signature != model_signature:
                self._model = yolo_cls(str(self.model_path))
                self._model_signature = model_signature
            source_frame = self._crop(frame, chart_area) if chart_area else frame
            started = time.perf_counter()
            kwargs = {
                "source": source_frame,
                "save": False,
                "imgsz": self.yolo_imgsz,
                "conf": self.yolo_confidence,
                "verbose": False,
            }
            device = self._yolo_device()
            if device is not None:
                kwargs["device"] = device
            results = self._model.predict(**kwargs)
            self.yolo_latency_ms = round((time.perf_counter() - started) * 1000, 1)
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
            self.yolo_latency_ms = None
            self._last_yolo_skipped = False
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
            "symbol_confidence": 55.0 if self._extract_pair_from_text(title) else None,
            "timeframe_confidence": 55.0 if self._extract_timeframe_from_text(title) else None,
            "price_extraction_confidence": None,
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
                    if conf is not None and conf < self.ocr_confidence_floor:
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
            symbol = self._extract_pair_from_text(text)
            timeframe = self._extract_timeframe_from_text(text)
            amount = self._extract_amount_from_text(text)
            return {
                "symbol": symbol,
                "timeframe": timeframe,
                "amount": amount,
                "symbol_confidence": self._field_confidence(symbol, tokens),
                "timeframe_confidence": self._field_confidence(timeframe, tokens),
                "price_extraction_confidence": self._average_ocr_confidence(price_labels),
                "sample": " ".join(text.split())[:240],
                "tokens": tokens[:120],
                "price_labels": price_labels[:50],
                "ocr_engine": "pytesseract",
            }
        except Exception:
            return empty

    @staticmethod
    def _field_confidence(value: Optional[str], tokens: List[Dict]) -> Optional[float]:
        if not value:
            return None
        normalized = str(value).upper().replace("/", "").replace(".", "")
        matches = []
        for token in tokens:
            text = str(token.get("text") or "").upper().replace("/", "").replace(".", "")
            if text and (text in normalized or normalized in text):
                conf = _safe_float(token.get("confidence"))
                if conf is not None:
                    matches.append(conf)
        if not matches:
            return 62.0
        return round(max(matches), 1)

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
        context = vision.get("context") or {}
        strategy = self._strategy_profile()
        calibration = context.get("calibration") or {}
        weights = calibration.get("weights") or {}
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
            "reliability": None,
            "volatility_score": vision.get("trend_intelligence", {}).get("volatility_score"),
            "risk_score": None,
        }

        if not vision.get("chart_detected") or candle_count < min_required_candles:
            return {}, indicators

        trend = vision.get("trend_intelligence") or {}
        ocr_confidence = _safe_float(vision.get("ocr_confidence"), 0) or 0
        volatility_score = _safe_float(trend.get("volatility_score"), 0) or 0
        breakout_probability = _safe_float(trend.get("breakout_probability"), 0) or 0
        reversal_probability = _safe_float(trend.get("reversal_probability"), 0) or 0
        alignment = context.get("timeframe_alignment") or {}
        regime = context.get("market_regime") or {}
        session = context.get("market_session") or {}
        persistence_context = context.get("signal_persistence") or {}
        chart_quality = min(100.0, chart_confidence * 100.0)
        candle_quality = min(100.0, candle_count * 2.8)

        buy_score = 50.0 + (color_bias * 22.0)
        if trend_direction == "up":
            buy_score += min(25.0, trend_strength * 0.32)
        elif trend_direction == "down":
            buy_score -= min(25.0, trend_strength * 0.32)

        patterns = [str(pattern).lower() for pattern in vision.get("patterns", [])]
        bullish_patterns = sum(1 for pattern in patterns if any(key in pattern for key in ("bullish", "morning", "hammer", "higher low")))
        bearish_patterns = sum(1 for pattern in patterns if any(key in pattern for key in ("bearish", "evening", "shooting", "lower high")))
        buy_score += min(13.0, bullish_patterns * 5.0)
        buy_score -= min(13.0, bearish_patterns * 5.0)
        if "bullish breakout" in patterns:
            buy_score += min(8.0, breakout_probability * 0.08)
        if "bearish breakdown" in patterns:
            buy_score -= min(8.0, breakout_probability * 0.08)
        buy_score = max(0.0, min(100.0, buy_score))
        sell_score = 100.0 - buy_score

        directional_edge = abs(buy_score - 50.0)
        evidence_score = (
            chart_quality * 0.20
            + candle_quality * 0.18 * weights.get("candle", 1.0)
            + min(100.0, trend_strength) * 0.18 * weights.get("trend", 1.0)
            + min(100.0, ocr_confidence) * 0.09 * weights.get("ocr", 1.0)
            + min(100.0, breakout_probability) * 0.10 * weights.get("breakout", 1.0)
            + min(100.0, directional_edge * 3.0) * 0.15
            + min(100.0, _safe_float(alignment.get("score"), 50) or 50) * 0.10 * strategy.get("alignment_weight", 1.0) * weights.get("timeframe", 1.0)
            + (8.0 if vision.get("yolo_active") else 0.0)
        )
        evidence_score *= calibration.get("confidence_multiplier", 1.0)
        noise_penalty = 0.0
        if chart_confidence < 0.55:
            noise_penalty += 14.0
        if candle_count < 16:
            noise_penalty += 10.0
        if volatility_score > 74:
            noise_penalty += 10.0 * weights.get("volatility_impact", 1.0)
        if not screen_text.get("symbol"):
            noise_penalty += 6.0
        if alignment.get("state") == "conflict":
            noise_penalty += 14.0 * strategy.get("alignment_weight", 1.0)
        if regime.get("type") == "ranging" and self.strategy_mode in {"trend", "swing"}:
            noise_penalty += 8.0
        if regime.get("type") == "high_volatility":
            noise_penalty += 7.0 * (1.0 / max(0.2, strategy.get("volatility_bias", 1.0)))
        if session.get("phase") == "closed":
            noise_penalty += 16.0
        elif session.get("phase") in {"market_open", "market_close"} and self.strategy_mode == "conservative":
            noise_penalty += 7.0
        if persistence_context.get("flip_risk", 0) >= 36:
            noise_penalty += 8.0
        reliability = max(0.0, min(96.0, evidence_score - noise_penalty))
        risk_score = max(4.0, min(96.0, 100.0 - reliability + volatility_score * 0.28 + reversal_probability * 0.16))

        min_reliability = float(strategy.get("min_reliability", 56.0)) + float(calibration.get("threshold_adjustment", 0.0))
        min_edge = float(strategy.get("min_edge", 8.0))
        if reliability < min_reliability or directional_edge < min_edge:
            signal = "HOLD"
        elif buy_score >= 59:
            signal = "BUY"
        elif buy_score <= 41:
            signal = "SELL"
        else:
            signal = "HOLD"

        confidence = max(42.0, min(95.0, reliability * 0.72 + directional_edge * 0.75 + chart_quality * 0.12))
        signal, confidence, reliability, validation = self._validate_contextual_signal(
            signal,
            confidence,
            reliability,
            buy_score,
            sell_score,
            vision,
            context,
            directional_edge,
        )
        risk_score = max(4.0, min(96.0, risk_score + validation.get("risk_adjustment", 0.0)))

        if risk_score >= 62 or chart_confidence < 0.55 or candle_count < 16:
            risk_level = "HIGH"
        elif risk_score <= 36 and confidence >= 72 and trend_strength >= 18:
            risk_level = "LOW"
        else:
            risk_level = "MODERATE"

        reasons = [
            f"Captured active screen source: {vision.get('source_debug', {}).get('captured_window_title') or 'current monitor'}",
            f"{candle_count} candles detected; chart quality {chart_quality:.0f}% and reliability {reliability:.0f}%",
            f"Short trend is {trend.get('short_trend', trend_direction).lower()} with {trend_strength:.1f}% screen momentum",
        ]
        if screen_text.get("symbol"):
            reasons.append(f"OCR detected symbol {screen_text['symbol']}")
        if screen_text.get("timeframe"):
            reasons.append(f"OCR detected timeframe {screen_text['timeframe']}")
        if vision.get("patterns"):
            reasons.append(f"{vision['patterns'][0]} detected from visible candles")
        if signal == "HOLD" and reliability < 54:
            reasons.append("Filtered weak setup: insufficient multi-factor confirmation")
        if validation.get("reason"):
            reasons.append(validation["reason"])

        indicators["overall_score"] = round(buy_score, 1)
        indicators["reliability"] = round(reliability, 1)
        indicators["risk_score"] = round(risk_score, 1)

        return {
            "signal": signal,
            "confidence": round(confidence, 1),
            "reliability": round(reliability, 1),
            "volatility_score": round(volatility_score, 1),
            "risk_score": round(risk_score, 1),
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
            "reversal_probability": round(reversal_probability, 1),
            "breakout_probability": round(breakout_probability, 1),
            "market_regime": context.get("market_regime"),
            "strategy_mode": self.strategy_mode,
            "strategy_name": strategy.get("name"),
            "timeframe_alignment": alignment,
            "multi_timeframe": context.get("timeframes"),
            "market_session": session,
            "signal_persistence": context.get("signal_persistence"),
            "context_memory": context.get("memory"),
            "learning": context.get("learning"),
            "calibration": calibration,
            "validation": validation,
            "analysis_quality": {
                "chart_quality": round(chart_quality, 1),
                "candle_quality": round(candle_quality, 1),
                "ocr_confidence": round(ocr_confidence, 1),
                "evidence_score": round(evidence_score, 1),
                "noise_penalty": round(noise_penalty, 1),
            },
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

    def _validate_contextual_signal(
        self,
        signal: str,
        confidence: float,
        reliability: float,
        buy_score: float,
        sell_score: float,
        vision: Dict,
        context: Dict,
        directional_edge: float,
    ) -> Tuple[str, float, float, Dict]:
        if signal not in {"BUY", "SELL"}:
            return signal, confidence, reliability, {"passed": False, "reason": "No directional signal passed base filters", "risk_adjustment": 0.0}

        strategy = self._strategy_profile()
        alignment = context.get("timeframe_alignment") or {}
        regime = context.get("market_regime") or {}
        persistence = context.get("signal_persistence") or {}
        session = context.get("market_session") or {}
        trend = vision.get("trend_intelligence") or {}
        patterns = [str(pattern).lower() for pattern in vision.get("patterns") or []]
        target_direction = "UP" if signal == "BUY" else "DOWN"
        majority = alignment.get("majority")
        validations = {
            "trend_confirmation": majority in {None, target_direction} or alignment.get("state") != "conflict",
            "candle_confirmation": any(
                key in " ".join(patterns)
                for key in (["bullish", "hammer", "morning", "higher low"] if signal == "BUY" else ["bearish", "shooting", "evening", "lower high"])
            ) or directional_edge >= 12,
            "volatility_validation": regime.get("type") not in {"high_volatility"} or self.strategy_mode in {"scalping", "aggressive"},
            "confidence_threshold": reliability >= strategy.get("min_reliability", 56.0),
            "multi_factor_agreement": (alignment.get("score", 50) >= 54 and directional_edge >= strategy.get("min_edge", 8.0)),
            "session_validation": session.get("phase") != "closed",
        }
        failed = [name for name, passed in validations.items() if not passed]
        adjusted_confidence = confidence
        adjusted_reliability = reliability
        risk_adjustment = 0.0

        if failed:
            adjusted_confidence = max(38.0, confidence - (len(failed) * 8.0))
            adjusted_reliability = max(0.0, reliability - (len(failed) * 7.0))
            risk_adjustment += len(failed) * 4.0

        flip_blocked = False
        if self._last_emitted_signal in {"BUY", "SELL"} and signal != self._last_emitted_signal:
            if self._pending_flip_signal == signal:
                self._pending_flip_count += 1
            else:
                self._pending_flip_signal = signal
                self._pending_flip_count = 1
            if self._pending_flip_count < strategy.get("flip_confirmations", 2):
                flip_blocked = True
        else:
            self._pending_flip_signal = None
            self._pending_flip_count = 0

        duplicate_blocked = (
            signal == self._last_emitted_signal
            and self.frame_count - self._last_signal_frame < strategy.get("cooldown_frames", 2)
        )

        decay = self._confidence_decay(signal, trend, regime, persistence)
        adjusted_confidence = max(35.0, adjusted_confidence - decay)
        adjusted_reliability = max(0.0, adjusted_reliability - decay * 0.75)

        reason = None
        final_signal = signal
        if flip_blocked:
            final_signal = "HOLD"
            reason = f"Signal flip requires {strategy.get('flip_confirmations', 2)} confirmations"
            risk_adjustment += 8.0
        elif duplicate_blocked:
            final_signal = "HOLD"
            reason = "Duplicate alert suppressed during strategy cooldown"
        elif failed:
            final_signal = "HOLD"
            reason = f"Context validation failed: {', '.join(failed[:2])}"

        if final_signal in {"BUY", "SELL"}:
            self._last_emitted_signal = final_signal
            self._last_signal_frame = self.frame_count

        return final_signal, adjusted_confidence, adjusted_reliability, {
            "passed": final_signal == signal and not failed,
            "checks": validations,
            "failed": failed,
            "reason": reason,
            "confidence_decay": round(decay, 1),
            "flip_confirmations": self._pending_flip_count,
            "risk_adjustment": round(risk_adjustment, 1),
            "score_side": "buy" if buy_score >= sell_score else "sell",
        }

    @staticmethod
    def _confidence_decay(signal: str, trend: Dict, regime: Dict, persistence: Dict) -> float:
        decay = 0.0
        momentum = _safe_float(trend.get("momentum_strength"), 0) or 0
        reversal = _safe_float(trend.get("reversal_probability"), 0) or 0
        if momentum < 12:
            decay += 7.0
        if reversal > 64 and signal in {"BUY", "SELL"}:
            decay += 6.0
        if regime.get("type") in {"reversal", "ranging"} and signal in {"BUY", "SELL"}:
            decay += 4.0
        if persistence.get("flip_risk", 0) > 42:
            decay += 5.0
        return min(22.0, decay)

    def _remember_frame(self, vision: Dict, screen_text: Dict, signal_payload: Dict, indicators: Dict):
        timestamp = _utc_now()
        signal = signal_payload.get("signal") or "HOLD"
        self._update_trade_outcomes(vision, screen_text)
        if signal in {"BUY", "SELL"}:
            self._open_learning_trade(vision, screen_text, signal_payload)
        self._signal_memory.append({
            "timestamp": timestamp,
            "frame": self.frame_count,
            "symbol": screen_text.get("symbol") or vision.get("detected_symbol"),
            "timeframe": screen_text.get("timeframe") or vision.get("timeframe"),
            "signal": signal,
            "confidence": signal_payload.get("confidence"),
            "reliability": signal_payload.get("reliability"),
            "trend": signal_payload.get("trend") or indicators.get("trend_direction"),
        })
        trend = vision.get("trend_intelligence") or {}
        self._trend_memory.append({
            "timestamp": timestamp,
            "frame": self.frame_count,
            "short": trend.get("short_trend"),
            "long": trend.get("long_trend"),
            "momentum": trend.get("momentum_strength"),
            "regime": (vision.get("context") or {}).get("market_regime", {}).get("type"),
        })
        for pattern in vision.get("patterns") or []:
            self._pattern_memory.append({"timestamp": timestamp, "frame": self.frame_count, "pattern": pattern})
        for zone in vision.get("liquidity_zones") or []:
            self._zone_memory.append({"timestamp": timestamp, "frame": self.frame_count, **zone})
        breakout = str(signal_payload.get("breakout_alert") or "").lower()
        if "no confirmed" not in breakout and signal == "HOLD":
            for zone in (vision.get("liquidity_zones") or [])[:2]:
                self._failed_breakout_zones.append({"timestamp": timestamp, "frame": self.frame_count, **zone})

    def _open_learning_trade(self, vision: Dict, screen_text: Dict, signal_payload: Dict):
        entry_price = _safe_float(signal_payload.get("entry_price") or vision.get("last_price"))
        if entry_price is None or entry_price <= 0:
            return
        context = vision.get("context") or {}
        duplicate = any(
            trade.get("signal") == signal_payload.get("signal")
            and trade.get("symbol") == (screen_text.get("symbol") or vision.get("detected_symbol"))
            and self.frame_count - int(trade.get("entry_frame", 0)) < 6
            for trade in self._open_trades
        )
        if duplicate:
            return
        trade = {
            "id": f"{self.frame_count}-{signal_payload.get('signal')}-{len(self._outcome_memory)}",
            "entry_timestamp": _utc_now(),
            "entry_frame": self.frame_count,
            "symbol": screen_text.get("symbol") or vision.get("detected_symbol"),
            "timeframe": screen_text.get("timeframe") or vision.get("timeframe") or "unknown",
            "signal": signal_payload.get("signal"),
            "entry_price": entry_price,
            "entry_confidence": signal_payload.get("confidence"),
            "entry_reliability": signal_payload.get("reliability"),
            "strategy": self.strategy_mode,
            "regime": (context.get("market_regime") or {}).get("type"),
            "session": (context.get("market_session") or {}).get("phase"),
            "patterns": list(vision.get("patterns") or [])[:5],
            "reasons": list(signal_payload.get("reasons") or [])[:5],
            "entry_quality": (signal_payload.get("entry_timing") or {}).get("entry_quality"),
            "execution_score": (signal_payload.get("execution_quality") or {}).get("score"),
            "quality_tier": (signal_payload.get("quality_tier") or {}).get("tier"),
            "max_favorable_pct": 0.0,
            "max_adverse_pct": 0.0,
            "status": "open",
        }
        self._open_trades.append(trade)
        self._confidence_memory.append(_safe_float(signal_payload.get("confidence"), 50) or 50)

    def _update_trade_outcomes(self, vision: Dict, screen_text: Dict):
        current_price = _safe_float(vision.get("last_price"))
        if current_price is None or current_price <= 0 or not self._open_trades:
            return
        remaining = deque(maxlen=16)
        for trade in list(self._open_trades):
            entry = _safe_float(trade.get("entry_price"))
            if entry is None or entry <= 0:
                continue
            direction = 1 if trade.get("signal") == "BUY" else -1
            profit_pct = ((current_price - entry) / entry) * 100.0 * direction
            trade["max_favorable_pct"] = max(float(trade.get("max_favorable_pct") or 0), profit_pct)
            trade["max_adverse_pct"] = min(float(trade.get("max_adverse_pct") or 0), profit_pct)
            age = self.frame_count - int(trade.get("entry_frame", self.frame_count))
            trend = str((vision.get("trend_intelligence") or {}).get("short_trend") or "").upper()
            reversal_against = (trade.get("signal") == "BUY" and trend == "DOWN") or (trade.get("signal") == "SELL" and trend == "UP")
            should_close = (
                age >= 18
                or profit_pct >= 0.35
                or profit_pct <= -0.28
                or (age >= 6 and reversal_against)
            )
            if should_close:
                outcome = {
                    **trade,
                    "exit_timestamp": _utc_now(),
                    "exit_frame": self.frame_count,
                    "exit_price": current_price,
                    "profit_pct": round(profit_pct, 4),
                    "duration_frames": age,
                    "reversal_timing": age if reversal_against else None,
                    "win": profit_pct > 0,
                    "classification": self._classify_outcome(trade, profit_pct, age, reversal_against, vision),
                    "exit_context": {
                        "trend": trend,
                        "regime": (vision.get("context") or {}).get("market_regime", {}).get("type"),
                    },
                }
                self._outcome_memory.append(outcome)
                self._learning_events.append({
                    "timestamp": outcome["exit_timestamp"],
                    "type": "outcome",
                    "classification": outcome["classification"],
                    "profit_pct": outcome["profit_pct"],
                    "strategy": outcome.get("strategy"),
                    "regime": outcome.get("regime"),
                })
            else:
                remaining.append(trade)
        self._open_trades = remaining

    @staticmethod
    def _classify_outcome(trade: Dict, profit_pct: float, age: int, reversal_against: bool, vision: Dict) -> str:
        patterns = " ".join(trade.get("patterns") or []).lower()
        if profit_pct > 0.25 and age <= 10:
            return "strong_prediction"
        if profit_pct > 0:
            return "weak_prediction" if age > 14 else "trend_continuation"
        if "breakout" in patterns and profit_pct <= 0:
            return "false_breakout"
        if reversal_against and age <= 8:
            return "premature_reversal"
        if age >= 16 and abs(profit_pct) < 0.12:
            return "late_signal"
        if (vision.get("trend_intelligence") or {}).get("momentum_strength", 0) < 10:
            return "momentum_failed"
        return "weak_prediction"

    def _quant_decision_engine(self, vision: Dict, screen_text: Dict, signal_payload: Dict, indicators: Dict) -> Dict:
        context = vision.get("context") or {}
        trend = vision.get("trend_intelligence") or {}
        learning = context.get("learning") or {}
        calibration = context.get("calibration") or {}
        regime = context.get("market_regime") or {}
        alignment = context.get("timeframe_alignment") or {}
        session = context.get("market_session") or {}
        portfolio = self._portfolio_intelligence(screen_text.get("symbol") or vision.get("detected_symbol"), signal_payload)
        probabilities = self._probabilistic_trade_intelligence(vision, signal_payload, context)
        scenarios = self._scenario_simulation(vision, signal_payload, probabilities)
        consensus = self._consensus_system(vision, signal_payload, context, learning, calibration, probabilities, portfolio)
        risk_adjusted = self._risk_adjusted_scoring(vision, signal_payload, probabilities, consensus, portfolio)
        confidence_distribution = self._confidence_distribution(vision, signal_payload, context, probabilities)
        tier = self._quality_tier(risk_adjusted, consensus, signal_payload, portfolio)
        narrative = self._market_narrative(vision, signal_payload, context, probabilities, tier)
        opportunity = {
            "timestamp": _utc_now(),
            "frame": self.frame_count,
            "symbol": screen_text.get("symbol") or vision.get("detected_symbol"),
            "signal": signal_payload.get("signal"),
            "tier": tier.get("tier"),
            "quality_score": risk_adjusted.get("opportunity_quality"),
            "consensus_score": consensus.get("score"),
            "risk_adjusted_edge": risk_adjusted.get("volatility_adjusted_edge"),
            "regime": regime.get("type"),
            "strategy": self.strategy_mode,
            "session": session.get("phase"),
            "alignment": alignment.get("score"),
        }
        self._opportunity_memory.append(opportunity)
        hierarchy = self._opportunity_hierarchy()
        global_risk = self._global_market_risk()
        if global_risk.get("risk_state") == "elevated":
            tier["institutional_filter"].append("Global signal quality is deteriorating")
            risk_adjusted["opportunity_quality"] = round(max(0.0, risk_adjusted.get("opportunity_quality", 0) - 6.0), 1)
        return {
            "probabilities": probabilities,
            "scenario_simulation": scenarios,
            "consensus": consensus,
            "risk_adjusted": risk_adjusted,
            "quality_tier": tier,
            "portfolio_intelligence": portfolio,
            "confidence_distribution": confidence_distribution,
            "market_narrative": narrative,
            "opportunity_ranking": hierarchy,
            "global_risk": global_risk,
        }

    def _probabilistic_trade_intelligence(self, vision: Dict, signal_payload: Dict, context: Dict) -> Dict:
        trend = vision.get("trend_intelligence") or {}
        regime = context.get("market_regime") or {}
        alignment = context.get("timeframe_alignment") or {}
        reliability = _safe_float(signal_payload.get("reliability"), 0) or 0
        confidence = _safe_float(signal_payload.get("confidence"), 0) or 0
        trend_strength = _safe_float(vision.get("trend_strength"), 0) or 0
        breakout = _safe_float(trend.get("breakout_probability"), 0) or 0
        reversal = _safe_float(trend.get("reversal_probability"), 0) or 0
        volatility = _safe_float(trend.get("volatility_score"), 0) or 0
        alignment_score = _safe_float(alignment.get("score"), 50) or 50
        continuation = min(96.0, max(4.0, reliability * 0.34 + confidence * 0.18 + trend_strength * 0.22 + alignment_score * 0.18 - reversal * 0.16))
        reversal_probability = min(96.0, max(4.0, reversal * 0.62 + (100 - alignment_score) * 0.16 + volatility * 0.12))
        fake_breakout = min(96.0, max(3.0, breakout * 0.28 + (100 - reliability) * 0.32 + (35 if regime.get("type") == "ranging" else 0) + volatility * 0.12))
        volatility_expansion = min(96.0, max(4.0, volatility * 0.54 + breakout * 0.24 + abs((_safe_float(signal_payload.get("buy_score"), 50) or 50) - 50) * 0.32))
        exhaustion = min(96.0, max(4.0, trend_strength * 0.24 + volatility * 0.22 + reversal * 0.34 + (18 if regime.get("type") == "high_volatility" else 0)))
        return {
            "continuation": round(continuation, 1),
            "reversal": round(reversal_probability, 1),
            "fake_breakout": round(fake_breakout, 1),
            "volatility_expansion": round(volatility_expansion, 1),
            "trend_exhaustion": round(exhaustion, 1),
        }

    @staticmethod
    def _scenario_simulation(vision: Dict, signal_payload: Dict, probabilities: Dict) -> Dict:
        signal = signal_payload.get("signal")
        continuation = probabilities.get("continuation", 0)
        reversal = probabilities.get("reversal", 0)
        fake = probabilities.get("fake_breakout", 0)
        vol = probabilities.get("volatility_expansion", 0)
        sideways = max(4.0, 100.0 - max(continuation, reversal, fake, vol) * 0.72)
        bullish = continuation if signal == "BUY" else reversal * 0.62
        bearish = continuation if signal == "SELL" else reversal * 0.62
        return {
            "bullish_continuation": round(max(3.0, min(96.0, bullish)), 1),
            "bearish_reversal": round(max(3.0, min(96.0, bearish)), 1),
            "sideways_consolidation": round(max(3.0, min(96.0, sideways)), 1),
            "fake_breakout": round(max(3.0, min(96.0, fake)), 1),
            "high_volatility_spike": round(max(3.0, min(96.0, vol)), 1),
        }

    def _portfolio_intelligence(self, symbol: Optional[str], signal_payload: Dict) -> Dict:
        group = self._correlation_group(symbol)
        direction = signal_payload.get("signal")
        open_trades = list(self._open_trades)
        same_group = [trade for trade in open_trades if self._correlation_group(trade.get("symbol")) == group]
        same_direction = [trade for trade in same_group if trade.get("signal") == direction]
        directional_bias = sum(1 if trade.get("signal") == "BUY" else -1 for trade in open_trades if trade.get("signal") in {"BUY", "SELL"})
        concentration = min(100.0, len(same_group) * 28.0 + len(same_direction) * 18.0)
        crowded = len(same_direction) >= 2 or abs(directional_bias) >= 4
        penalty = min(24.0, concentration * 0.18 + (10.0 if crowded else 0.0))
        return {
            "correlation_group": group,
            "open_positions": len(open_trades),
            "same_group_positions": len(same_group),
            "same_direction_positions": len(same_direction),
            "directional_bias": directional_bias,
            "concentration_risk": round(concentration, 1),
            "crowded_setup": crowded,
            "confidence_penalty": round(penalty, 1),
            "warnings": self._portfolio_warnings(crowded, concentration, group),
        }

    @staticmethod
    def _portfolio_warnings(crowded: bool, concentration: float, group: str) -> List[str]:
        warnings = []
        if crowded:
            warnings.append("Crowded directional exposure")
        if concentration >= 55:
            warnings.append(f"Concentration risk in {group}")
        return warnings

    @staticmethod
    def _correlation_group(symbol: Optional[str]) -> str:
        text = str(symbol or "").upper()
        if any(token in text for token in ("BTC", "ETH", "USDT", "SOL", "DOGE")):
            return "crypto"
        if any(token in text for token in ("USD", "EUR", "JPY", "GBP", "AUD", "CAD", "CHF")) and "/" in text:
            return "forex"
        if text in {"NIFTY", "BANKNIFTY"} or text.endswith(".NS"):
            if "BANK" in text or text in {"HDFCBANK.NS", "ICICIBANK.NS", "SBIN.NS", "BANKNIFTY"}:
                return "india_banks"
            if text in {"TCS.NS", "INFY.NS", "WIPRO.NS"}:
                return "india_it"
            return "india_equity"
        return "general"

    def _consensus_system(self, vision: Dict, signal_payload: Dict, context: Dict, learning: Dict, calibration: Dict, probabilities: Dict, portfolio: Dict) -> Dict:
        trend = vision.get("trend_intelligence") or {}
        alignment = context.get("timeframe_alignment") or {}
        regime = context.get("market_regime") or {}
        components = {
            "chart_structure": min(100.0, float(vision.get("chart_area", {}).get("confidence") or 0) * 100),
            "candlestick": min(100.0, len(vision.get("patterns") or []) * 18.0 + min(45.0, float(vision.get("candle_count") or 0) * 1.5)),
            "trend": min(100.0, _safe_float(trend.get("momentum_strength"), vision.get("trend_strength") or 0) or 0),
            "volatility": max(0.0, 100.0 - abs((_safe_float(trend.get("volatility_score"), 45) or 45) - 45) * 1.35),
            "ocr": _safe_float(vision.get("ocr_confidence"), 62) or 62,
            "learning": _safe_float(learning.get("win_rate"), 50) or 50,
            "strategy": _safe_float((learning.get("strategy_performance") or {}).get(self.strategy_mode, {}).get("win_rate"), learning.get("win_rate") or 50) or 50,
            "regime": _safe_float((learning.get("regime_performance") or {}).get(regime.get("type"), {}).get("win_rate"), 50) or 50,
            "timeframe": _safe_float(alignment.get("score"), 50) or 50,
            "probability": probabilities.get("continuation", 50),
        }
        weights = calibration.get("weights") or {}
        score = (
            components["chart_structure"] * 0.10
            + components["candlestick"] * 0.10 * weights.get("candle", 1.0)
            + components["trend"] * 0.14 * weights.get("trend", 1.0)
            + components["volatility"] * 0.08
            + components["ocr"] * 0.06 * weights.get("ocr", 1.0)
            + components["learning"] * 0.11
            + components["strategy"] * 0.10
            + components["regime"] * 0.08
            + components["timeframe"] * 0.13 * weights.get("timeframe", 1.0)
            + components["probability"] * 0.10
            - portfolio.get("confidence_penalty", 0)
        )
        return {
            "score": round(max(0.0, min(100.0, score)), 1),
            "components": {key: round(value, 1) for key, value in components.items()},
            "agreement": "strong" if score >= 78 else "moderate" if score >= 62 else "weak",
        }

    @staticmethod
    def _risk_adjusted_scoring(vision: Dict, signal_payload: Dict, probabilities: Dict, consensus: Dict, portfolio: Dict) -> Dict:
        atr = _safe_float(vision.get("atr"), 0) or 0
        price = _safe_float(vision.get("last_price"), signal_payload.get("entry_price") or 0) or 0
        volatility_pct = (atr / price * 100.0) if price > 0 and atr > 0 else (_safe_float(signal_payload.get("volatility_score"), 35) or 35) / 18.0
        edge = max(0.0, probabilities.get("continuation", 0) - probabilities.get("reversal", 0) * 0.45 - probabilities.get("fake_breakout", 0) * 0.35)
        expected_reward = edge * max(0.08, volatility_pct) / 100.0
        expected_drawdown = (probabilities.get("fake_breakout", 0) * 0.012) + (probabilities.get("trend_exhaustion", 0) * 0.008) + portfolio.get("concentration_risk", 0) * 0.004
        volatility_adjusted_edge = edge / max(1.0, volatility_pct * 8.0)
        opportunity_quality = consensus.get("score", 0) * 0.48 + edge * 0.32 + max(0.0, 100.0 - expected_drawdown * 12.0) * 0.20
        return {
            "expected_reward": round(expected_reward, 3),
            "expected_drawdown": round(expected_drawdown, 3),
            "volatility_adjusted_edge": round(volatility_adjusted_edge, 2),
            "confidence_weighted_quality": round(consensus.get("score", 0) * ((_safe_float(signal_payload.get("confidence"), 50) or 50) / 100.0), 1),
            "opportunity_quality": round(max(0.0, min(100.0, opportunity_quality)), 1),
        }

    @staticmethod
    def _confidence_distribution(vision: Dict, signal_payload: Dict, context: Dict, probabilities: Dict) -> Dict:
        trend = vision.get("trend_intelligence") or {}
        regime = context.get("market_regime") or {}
        return {
            "directional_certainty": round(min(100.0, abs((_safe_float(signal_payload.get("buy_score"), 50) or 50) - 50) * 2.2 + (_safe_float(signal_payload.get("reliability"), 0) or 0) * 0.35), 1),
            "volatility_certainty": round(max(0.0, 100.0 - abs((_safe_float(trend.get("volatility_score"), 50) or 50) - 45) * 1.4), 1),
            "breakout_certainty": round(max(0.0, 100.0 - probabilities.get("fake_breakout", 0)) * 0.45 + probabilities.get("volatility_expansion", 0) * 0.35, 1),
            "regime_certainty": round(min(100.0, (_safe_float(regime.get("trend_strength"), 0) or 0) * 1.5 + (_safe_float(context.get("timeframe_alignment", {}).get("score"), 50) or 50) * 0.45), 1),
        }

    @staticmethod
    def _quality_tier(risk_adjusted: Dict, consensus: Dict, signal_payload: Dict, portfolio: Dict) -> Dict:
        score = min(risk_adjusted.get("opportunity_quality", 0), consensus.get("score", 0) + 6)
        filters = []
        if portfolio.get("crowded_setup"):
            score -= 8
            filters.append("Crowded correlated setup")
        if (_safe_float(signal_payload.get("risk_score"), 50) or 50) >= 70:
            score -= 8
            filters.append("Risk score elevated")
        if (_safe_float(signal_payload.get("reliability"), 0) or 0) < 58:
            filters.append("Reliability below institutional threshold")
        if score >= 86:
            tier = "S Tier"
        elif score >= 74:
            tier = "A Tier"
        elif score >= 62:
            tier = "B Tier"
        elif score >= 50:
            tier = "C Tier"
        else:
            tier = "Ignore"
        strong_recommendation = tier in {"S Tier", "A Tier"} and signal_payload.get("signal") in {"BUY", "SELL"} and not filters
        return {
            "tier": tier,
            "score": round(max(0.0, min(100.0, score)), 1),
            "strong_recommendation": strong_recommendation,
            "institutional_filter": filters,
        }

    def _opportunity_hierarchy(self) -> Dict:
        opportunities = sorted(
            list(self._opportunity_memory)[-24:],
            key=lambda item: (_safe_float(item.get("quality_score"), 0) or 0, _safe_float(item.get("consensus_score"), 0) or 0),
            reverse=True,
        )
        return {
            "rank": next((index + 1 for index, item in enumerate(opportunities) if item.get("frame") == self.frame_count), None),
            "top": opportunities[:5],
            "active_count": len(opportunities),
        }

    def _global_market_risk(self) -> Dict:
        recent = list(self._opportunity_memory)[-12:]
        if not recent:
            return {"risk_state": "normal", "average_quality": None, "signal_pressure": 0}
        avg_quality = sum(_safe_float(item.get("quality_score"), 0) or 0 for item in recent) / len(recent)
        signal_pressure = sum(1 for item in recent if item.get("signal") in {"BUY", "SELL"})
        poor = avg_quality < 48 or signal_pressure >= 8
        return {
            "risk_state": "elevated" if poor else "normal",
            "average_quality": round(avg_quality, 1),
            "signal_pressure": signal_pressure,
        }

    @staticmethod
    def _market_narrative(vision: Dict, signal_payload: Dict, context: Dict, probabilities: Dict, tier: Dict) -> Dict:
        regime = (context.get("market_regime") or {}).get("type") or "unknown"
        alignment = (context.get("timeframe_alignment") or {}).get("state") or "neutral"
        signal = signal_payload.get("signal") or "HOLD"
        if tier.get("tier") in {"S Tier", "A Tier"}:
            opportunity_type = f"{signal.lower()} continuation" if probabilities.get("continuation", 0) >= probabilities.get("reversal", 0) else "reversal watch"
        elif probabilities.get("fake_breakout", 0) >= 55:
            opportunity_type = "fake breakout risk"
        else:
            opportunity_type = "wait for confirmation"
        summary = (
            f"{regime.replace('_', ' ')} tape with {alignment} timeframe structure; "
            f"{opportunity_type} is the dominant setup."
        )
        return {
            "summary": summary,
            "dominant_behavior": regime,
            "strongest_opportunity_type": opportunity_type,
            "why": [
                f"Continuation probability {probabilities.get('continuation', 0):.0f}%",
                f"Fake breakout probability {probabilities.get('fake_breakout', 0):.0f}%",
                f"Quality tier {tier.get('tier')}",
            ],
        }

    def _trade_lifecycle_engine(self, vision: Dict, screen_text: Dict, signal_payload: Dict, indicators: Dict) -> Dict:
        symbol = screen_text.get("symbol") or vision.get("detected_symbol")
        signal = signal_payload.get("signal") or "HOLD"
        current_trade = self._current_lifecycle_trade(symbol)
        entry_timing = self._entry_timing_intelligence(vision, signal_payload, current_trade)
        exit_intelligence = self._exit_intelligence(vision, signal_payload, current_trade)
        lifecycle = self._lifecycle_stage(signal_payload, current_trade, entry_timing, exit_intelligence)
        stop_intelligence = self._stop_loss_intelligence(vision, signal_payload, current_trade)
        position_sizing = self._position_sizing_intelligence(signal_payload, vision)
        monitoring = self._realtime_trade_monitoring(vision, signal_payload, current_trade)
        execution_quality = self._execution_quality_scoring(vision, signal_payload, entry_timing, exit_intelligence, monitoring)
        alert_priority = self._autonomous_alert_priority(signal_payload, execution_quality, monitoring)
        hold_management = self._hold_state_management(vision, signal_payload, entry_timing, monitoring)
        trade_adaptation = self._active_trade_adaptation(vision, signal_payload, current_trade, monitoring, exit_intelligence)
        memory = self._adaptive_trade_memory()

        event = {
            "timestamp": _utc_now(),
            "frame": self.frame_count,
            "symbol": symbol,
            "signal": signal,
            "stage": lifecycle.get("stage"),
            "alert_priority": alert_priority.get("priority"),
            "entry_quality": entry_timing.get("entry_quality"),
            "exit_pressure": exit_intelligence.get("exit_pressure"),
            "execution_score": execution_quality.get("score"),
        }
        self._execution_memory.append(event)
        if lifecycle.get("event"):
            self._lifecycle_events.append({**event, "event": lifecycle.get("event")})

        return {
            "trade_lifecycle": lifecycle,
            "entry_timing": entry_timing,
            "exit_intelligence": exit_intelligence,
            "trade_monitoring": monitoring,
            "stop_intelligence": stop_intelligence,
            "position_sizing": position_sizing,
            "alert_priority": alert_priority,
            "execution_quality": execution_quality,
            "trade_adaptation": trade_adaptation,
            "hold_management": hold_management,
            "adaptive_trade_memory": memory,
        }

    def _current_lifecycle_trade(self, symbol: Optional[str]) -> Optional[Dict]:
        open_trades = list(self._open_trades)
        if not open_trades:
            return None
        symbol_text = str(symbol or "").upper()
        exact = [trade for trade in open_trades if str(trade.get("symbol") or "").upper() == symbol_text]
        candidates = exact or open_trades
        return max(candidates, key=lambda trade: int(trade.get("entry_frame", 0)))

    def _lifecycle_stage(self, signal_payload: Dict, current_trade: Optional[Dict], entry: Dict, exit_plan: Dict) -> Dict:
        signal = signal_payload.get("signal") or "HOLD"
        tier = (signal_payload.get("quality_tier") or {}).get("tier")
        event = None
        if current_trade:
            age = self.frame_count - int(current_trade.get("entry_frame", self.frame_count))
            exit_pressure = _safe_float(exit_plan.get("exit_pressure"), 0) or 0
            if exit_pressure >= 72:
                stage = "exit"
                event = "exit_pressure"
            elif age >= 8 and (_safe_float(current_trade.get("max_favorable_pct"), 0) or 0) > 0.18:
                stage = "scaling"
            else:
                stage = "active_trade"
        elif signal in {"BUY", "SELL"}:
            entry_quality = _safe_float(entry.get("entry_quality"), signal_payload.get("confidence") or 0) or 0
            if tier in {"S Tier", "A Tier"} and entry_quality >= 70:
                stage = "entry"
                event = "entry_ready"
            else:
                stage = "pre_entry"
        else:
            stage = "post_trade_analysis" if list(self._outcome_memory)[-1:] else "pre_entry"
        return {
            "stage": stage,
            "event": event,
            "active_trade_id": current_trade.get("id") if current_trade else None,
            "active_trade_age_frames": self.frame_count - int(current_trade.get("entry_frame", self.frame_count)) if current_trade else 0,
            "lifecycle_map": ["pre_entry", "entry", "active_trade", "scaling", "exit", "post_trade_analysis"],
        }

    def _entry_timing_intelligence(self, vision: Dict, signal_payload: Dict, current_trade: Optional[Dict]) -> Dict:
        signal = signal_payload.get("signal") or "HOLD"
        trend = vision.get("trend_intelligence") or {}
        probabilities = signal_payload.get("probabilities") or {}
        consensus = signal_payload.get("consensus") or {}
        quality = signal_payload.get("quality_tier") or {}
        regime = (vision.get("context") or {}).get("market_regime") or {}
        patterns = " ".join(vision.get("patterns") or []).lower()
        momentum = _safe_float(trend.get("momentum_strength"), signal_payload.get("momentum_strength") or 0) or 0
        continuation = _safe_float(probabilities.get("continuation"), 50) or 50
        fake_breakout = _safe_float(probabilities.get("fake_breakout"), 50) or 50
        consensus_score = _safe_float(consensus.get("score"), signal_payload.get("confidence") or 0) or 0
        candle_confirmation = any(token in patterns for token in (["bullish", "hammer", "morning", "higher low"] if signal == "BUY" else ["bearish", "shooting", "evening", "lower high"]))
        breakout_confirmed = "breakout" in patterns or "breakdown" in patterns or (_safe_float(signal_payload.get("breakout_probability"), 0) or 0) >= 58
        pullback_quality = max(0.0, min(100.0, 74.0 - fake_breakout * 0.42 + (12.0 if regime.get("type") in {"trending", "breakout"} else 0.0)))
        entry_quality = max(0.0, min(100.0, consensus_score * 0.36 + continuation * 0.22 + momentum * 0.18 + pullback_quality * 0.16 + (8.0 if candle_confirmation else 0.0)))
        if current_trade:
            action = "do_not_add"
            reason = "Active trade already owns this lifecycle"
        elif signal not in {"BUY", "SELL"}:
            action = "wait"
            reason = "No executable directional setup"
        elif quality.get("tier") not in {"S Tier", "A Tier"}:
            action = "wait_for_confirmation"
            reason = "Quality tier is below execution threshold"
        elif entry_quality >= 76 and candle_confirmation and fake_breakout < 52:
            action = "enter_now"
            reason = "Entry timing has candle confirmation and low fake breakout risk"
        elif breakout_confirmed and continuation >= 66:
            action = "enter_on_breakout_confirmation"
            reason = "Breakout continuation probability is strong"
        else:
            action = "wait_for_pullback"
            reason = "Setup needs cleaner timing before execution"
        return {
            "action": action,
            "entry_quality": round(entry_quality, 1),
            "candle_confirmation": candle_confirmation,
            "pullback_quality": round(pullback_quality, 1),
            "breakout_confirmation": breakout_confirmed,
            "momentum_alignment": round(momentum, 1),
            "opportunity_decay": round(max(0.0, fake_breakout * 0.36 + _safe_float(probabilities.get("trend_exhaustion"), 0) * 0.28), 1),
            "reason": reason,
        }

    def _exit_intelligence(self, vision: Dict, signal_payload: Dict, current_trade: Optional[Dict]) -> Dict:
        trend = vision.get("trend_intelligence") or {}
        probabilities = signal_payload.get("probabilities") or {}
        current_price = _safe_float(vision.get("last_price"), signal_payload.get("entry_price"))
        reversal = _safe_float(probabilities.get("reversal"), 0) or 0
        exhaustion = _safe_float(probabilities.get("trend_exhaustion"), 0) or 0
        volatility = _safe_float(trend.get("volatility_score"), signal_payload.get("volatility_score") or 0) or 0
        momentum = _safe_float(trend.get("momentum_strength"), signal_payload.get("momentum_strength") or 0) or 0
        profit_pct = 0.0
        if current_trade and current_price:
            entry = _safe_float(current_trade.get("entry_price"))
            direction = 1 if current_trade.get("signal") == "BUY" else -1
            if entry and entry > 0:
                profit_pct = ((current_price - entry) / entry) * 100.0 * direction
        weakening = momentum < 18 or reversal >= 62
        exit_pressure = max(0.0, min(100.0, reversal * 0.34 + exhaustion * 0.28 + volatility * 0.16 + (18.0 if weakening else 0.0) + max(0.0, profit_pct) * 18.0))
        if not current_trade:
            action = "no_active_trade"
        elif exit_pressure >= 78:
            action = "full_exit"
        elif profit_pct > 0.18 and exit_pressure >= 58:
            action = "partial_exit"
        elif weakening:
            action = "tighten_trailing_protection"
        else:
            action = "hold_continuation"
        return {
            "action": action,
            "exit_pressure": round(exit_pressure, 1),
            "profit_pct": round(profit_pct, 4),
            "reversal_risk": round(reversal, 1),
            "trend_exhaustion": round(exhaustion, 1),
            "weakening_momentum": weakening,
            "trailing_protection": "tight" if exit_pressure >= 58 else "normal",
            "profit_taking_zone": signal_payload.get("take_profit"),
        }

    @staticmethod
    def _stop_loss_intelligence(vision: Dict, signal_payload: Dict, current_trade: Optional[Dict]) -> Dict:
        signal = (current_trade or {}).get("signal") or signal_payload.get("signal")
        price = _safe_float(vision.get("last_price"), signal_payload.get("entry_price"))
        atr = _safe_float(vision.get("atr"), 0) or 0
        support = list(vision.get("support_levels") or signal_payload.get("support_levels") or [])
        resistance = list(vision.get("resistance_levels") or signal_payload.get("resistance_levels") or [])
        volatility = _safe_float(signal_payload.get("volatility_score"), 40) or 40
        buffer = atr * (1.15 if volatility < 55 else 1.55) if atr else (price or 0) * (0.0025 if volatility < 55 else 0.0045)
        if signal == "BUY":
            structural = _safe_float(support[0]) if support else None
            invalidation = structural if structural else (price - buffer if price else None)
            trailing = price - buffer * 0.82 if price else None
        elif signal == "SELL":
            structural = _safe_float(resistance[0]) if resistance else None
            invalidation = structural if structural else (price + buffer if price else None)
            trailing = price + buffer * 0.82 if price else None
        else:
            invalidation = None
            trailing = None
        return {
            "stop_zone": _round_or_none(invalidation, 4),
            "trailing_stop": _round_or_none(trailing, 4),
            "invalidation_level": _round_or_none(invalidation, 4),
            "volatility_buffer": _round_or_none(buffer, 4),
            "logic": "volatility_adjusted_structure",
        }

    def _position_sizing_intelligence(self, signal_payload: Dict, vision: Dict) -> Dict:
        confidence = _safe_float(signal_payload.get("confidence"), 0) or 0
        consensus = _safe_float((signal_payload.get("consensus") or {}).get("score"), confidence) or confidence
        volatility = _safe_float(signal_payload.get("volatility_score"), 45) or 45
        portfolio = signal_payload.get("portfolio_intelligence") or {}
        learning = ((vision.get("context") or {}).get("learning") or {}).get("strategy_performance") or {}
        strategy_win_rate = _safe_float((learning.get(self.strategy_mode) or {}).get("win_rate"), 50) or 50
        sizing_score = consensus * 0.34 + confidence * 0.26 + strategy_win_rate * 0.20 + max(0.0, 100.0 - volatility) * 0.12 - (_safe_float(portfolio.get("concentration_risk"), 0) or 0) * 0.22
        if sizing_score >= 76:
            size = "aggressive"
        elif sizing_score >= 58:
            size = "moderate"
        else:
            size = "conservative"
        return {
            "recommended_size": size,
            "sizing_score": round(max(0.0, min(100.0, sizing_score)), 1),
            "max_risk_units": round(0.35 if size == "conservative" else 0.65 if size == "moderate" else 1.0, 2),
            "reason": "Adjusted for confidence, volatility, portfolio exposure, and strategy history",
        }

    def _realtime_trade_monitoring(self, vision: Dict, signal_payload: Dict, current_trade: Optional[Dict]) -> Dict:
        confidence = _safe_float(signal_payload.get("confidence"), 0) or 0
        trend = vision.get("trend_intelligence") or {}
        probabilities = signal_payload.get("probabilities") or {}
        volatility = _safe_float(trend.get("volatility_score"), signal_payload.get("volatility_score") or 0) or 0
        reversal = _safe_float(probabilities.get("reversal"), 0) or 0
        continuation = _safe_float(probabilities.get("continuation"), 0) or 0
        liquidity_shift = min(100.0, len(vision.get("liquidity_zones") or []) * 16.0 + volatility * 0.18)
        if current_trade:
            direction = current_trade.get("signal")
            short_trend = str(trend.get("short_trend") or "").upper()
            invalidated = (direction == "BUY" and short_trend == "DOWN") or (direction == "SELL" and short_trend == "UP")
        else:
            invalidated = False
        live_confidence = max(0.0, min(100.0, confidence * 0.48 + continuation * 0.28 + max(0.0, 100.0 - reversal) * 0.18 - (10.0 if invalidated else 0.0)))
        return {
            "live_confidence": round(live_confidence, 1),
            "confidence_evolution": self._confidence_evolution(confidence),
            "trend_continuation": round(continuation, 1),
            "volatility_shift": round(volatility, 1),
            "reversal_risk": round(reversal, 1),
            "liquidity_shift": round(liquidity_shift, 1),
            "invalidated": invalidated,
        }

    def _confidence_evolution(self, confidence: float) -> str:
        recent = list(self._confidence_memory)[-6:]
        if len(recent) < 3:
            return "forming"
        average = sum(recent) / len(recent)
        if confidence >= average + 5:
            return "strengthening"
        if confidence <= average - 5:
            return "weakening"
        return "stable"

    @staticmethod
    def _execution_quality_scoring(vision: Dict, signal_payload: Dict, entry_timing: Dict, exit_intelligence: Dict, monitoring: Dict) -> Dict:
        entry_quality = _safe_float(entry_timing.get("entry_quality"), 0) or 0
        live_confidence = _safe_float(monitoring.get("live_confidence"), 0) or 0
        exit_pressure = _safe_float(exit_intelligence.get("exit_pressure"), 0) or 0
        slippage_risk = min(100.0, (_safe_float(signal_payload.get("volatility_score"), 35) or 35) * 0.72 + (_safe_float(signal_payload.get("risk_score"), 45) or 45) * 0.22)
        timing_quality = max(0.0, min(100.0, entry_quality * 0.56 + live_confidence * 0.26 + max(0.0, 100.0 - slippage_risk) * 0.18))
        score = max(0.0, min(100.0, timing_quality - exit_pressure * 0.18))
        return {
            "score": round(score, 1),
            "entry_precision": round(entry_quality, 1),
            "exit_precision": round(max(0.0, 100.0 - exit_pressure), 1),
            "timing_quality": round(timing_quality, 1),
            "slippage_risk": round(slippage_risk, 1),
            "opportunity_decay": entry_timing.get("opportunity_decay"),
        }

    @staticmethod
    def _autonomous_alert_priority(signal_payload: Dict, execution_quality: Dict, monitoring: Dict) -> Dict:
        tier = (signal_payload.get("quality_tier") or {}).get("tier")
        signal = signal_payload.get("signal")
        score = _safe_float(execution_quality.get("score"), 0) or 0
        invalidated = bool(monitoring.get("invalidated"))
        if invalidated:
            priority = "risk_escalation"
            suppress = False
        elif signal not in {"BUY", "SELL"}:
            priority = "silent_watch"
            suppress = True
        elif tier == "S Tier" and score >= 78:
            priority = "critical"
            suppress = False
        elif tier in {"S Tier", "A Tier"} and score >= 64:
            priority = "high"
            suppress = False
        elif score >= 52:
            priority = "watch"
            suppress = True
        else:
            priority = "suppress"
            suppress = True
        return {
            "priority": priority,
            "suppress_alert": suppress,
            "spam_control": "only_escalate_high_edge_or_risk_events",
        }

    @staticmethod
    def _hold_state_management(vision: Dict, signal_payload: Dict, entry_timing: Dict, monitoring: Dict) -> Dict:
        regime = ((vision.get("context") or {}).get("market_regime") or {}).get("type")
        reasons = []
        if signal_payload.get("signal") == "HOLD":
            reasons.append("No institutional execution edge")
        if regime in {"ranging", "high_volatility"}:
            reasons.append(f"{regime.replace('_', ' ')} conditions require patience")
        if entry_timing.get("action") in {"wait_for_pullback", "wait_for_confirmation"}:
            reasons.append(entry_timing.get("reason"))
        if monitoring.get("invalidated"):
            reasons.append("Active setup invalidated by live trend")
        return {
            "state": "avoid" if monitoring.get("invalidated") else "wait" if reasons else "ready",
            "reasons": [reason for reason in reasons if reason][:4],
            "no_trade_quality": "high" if len(reasons) >= 2 else "normal",
        }

    @staticmethod
    def _active_trade_adaptation(vision: Dict, signal_payload: Dict, current_trade: Optional[Dict], monitoring: Dict, exit_intelligence: Dict) -> Dict:
        if not current_trade:
            return {"state": "no_active_trade", "adjustment": 0.0, "reason": "No active lifecycle trade"}
        live_confidence = _safe_float(monitoring.get("live_confidence"), 0) or 0
        exit_pressure = _safe_float(exit_intelligence.get("exit_pressure"), 0) or 0
        if monitoring.get("invalidated"):
            return {"state": "invalidated", "adjustment": -18.0, "reason": "Live trend moved against the trade"}
        if live_confidence >= 72 and exit_pressure < 48:
            return {"state": "strengthening", "adjustment": 8.0, "reason": "Continuation evidence is improving"}
        if exit_pressure >= 62:
            return {"state": "downgraded", "adjustment": -10.0, "reason": "Exit pressure is rising"}
        return {"state": "stable", "adjustment": 0.0, "reason": "Trade evidence remains balanced"}

    def _adaptive_trade_memory(self) -> Dict:
        outcomes = list(self._outcome_memory)[-80:]
        if not outcomes:
            return {
                "best_entry_types": [],
                "failed_exit_patterns": [],
                "profitable_continuations": 0,
                "regime_execution_quality": {},
            }
        wins = [item for item in outcomes if item.get("win")]
        failed = [item for item in outcomes if not item.get("win")]
        best_patterns: Dict[str, int] = {}
        failed_patterns: Dict[str, int] = {}
        for item in wins:
            for pattern in item.get("patterns") or []:
                best_patterns[str(pattern)] = best_patterns.get(str(pattern), 0) + 1
        for item in failed:
            classification = str(item.get("classification") or "failed_exit")
            failed_patterns[classification] = failed_patterns.get(classification, 0) + 1
        regime_quality: Dict[str, Dict] = {}
        for item in outcomes:
            key = str(item.get("regime") or "unknown")
            bucket = regime_quality.setdefault(key, {"total": 0, "wins": 0})
            bucket["total"] += 1
            bucket["wins"] += 1 if item.get("win") else 0
        return {
            "best_entry_types": [key for key, _ in sorted(best_patterns.items(), key=lambda pair: pair[1], reverse=True)[:4]],
            "failed_exit_patterns": [key for key, _ in sorted(failed_patterns.items(), key=lambda pair: pair[1], reverse=True)[:4]],
            "profitable_continuations": sum(1 for item in wins if item.get("classification") == "trend_continuation"),
            "regime_execution_quality": {
                key: round((value["wins"] / max(1, value["total"])) * 100.0, 1)
                for key, value in regime_quality.items()
            },
            "recent_execution_events": list(self._execution_memory)[-8:],
        }

    def _meta_intelligence_engine(self, vision: Dict, screen_text: Dict, signal_payload: Dict, indicators: Dict) -> Dict:
        symbol = screen_text.get("symbol") or vision.get("detected_symbol")
        context = vision.get("context") or {}
        market_event = {
            "timestamp": _utc_now(),
            "frame": self.frame_count,
            "symbol": symbol,
            "group": self._correlation_group(symbol),
            "signal": signal_payload.get("signal") or "HOLD",
            "tier": (signal_payload.get("quality_tier") or {}).get("tier"),
            "regime": (context.get("market_regime") or {}).get("type"),
            "state": self._institutional_market_state(vision, signal_payload, context).get("state"),
            "quality": _safe_float((signal_payload.get("risk_adjusted") or {}).get("opportunity_quality"), 0) or 0,
            "consensus": _safe_float((signal_payload.get("consensus") or {}).get("score"), 0) or 0,
            "execution": _safe_float((signal_payload.get("execution_quality") or {}).get("score"), 0) or 0,
            "volatility": _safe_float(signal_payload.get("volatility_score"), 0) or 0,
            "directional_bias": 1 if signal_payload.get("signal") == "BUY" else -1 if signal_payload.get("signal") == "SELL" else 0,
        }
        self._market_memory.append(market_event)

        cross_market = self._cross_market_intelligence()
        institutional_state = self._institutional_market_state(vision, signal_payload, context)
        environment = self._strategic_environment_scoring(cross_market, institutional_state)
        matching = self._strategy_environment_matching(context, environment, institutional_state)
        strategic_plan = self._strategic_planner(environment, matching, cross_market, institutional_state)
        global_awareness = self._global_risk_awareness(cross_market, environment, institutional_state)
        narrative = self._strategic_market_narrative(cross_market, institutional_state, environment, matching)
        narrative_confidence = self._narrative_confidence(cross_market, environment, institutional_state, matching)
        research = self._autonomous_research_engine(cross_market, institutional_state, environment, matching)
        long_horizon = self._long_horizon_intelligence()
        summaries = self._autonomous_intelligence_summaries(narrative, research, strategic_plan, global_awareness)
        self_evaluation = self._long_term_self_evaluation()
        memory = self._autonomous_market_memory()

        if research.get("publish_summary"):
            self._research_summaries.append({
                "timestamp": _utc_now(),
                "frame": self.frame_count,
                "headline": research.get("summary"),
                "themes": research.get("emerging_themes"),
                "warnings": research.get("strategic_warnings"),
            })

        return {
            "cross_market_intelligence": cross_market,
            "strategic_market_narrative": narrative,
            "autonomous_research": research,
            "long_horizon_intelligence": long_horizon,
            "strategic_environment": environment,
            "strategy_environment_match": matching,
            "institutional_market_state": institutional_state,
            "autonomous_market_memory": memory,
            "strategic_plan": strategic_plan,
            "global_risk_awareness": global_awareness,
            "narrative_confidence": narrative_confidence,
            "autonomous_summaries": summaries,
            "long_term_self_evaluation": self_evaluation,
        }

    def _cross_market_intelligence(self) -> Dict:
        recent = list(self._market_memory)[-80:]
        groups: Dict[str, Dict] = {}
        for item in recent:
            group = item.get("group") or "general"
            bucket = groups.setdefault(group, {"signals": 0, "buy": 0, "sell": 0, "quality": 0.0, "volatility": 0.0, "momentum": 0.0})
            bucket["signals"] += 1
            bucket["buy"] += 1 if item.get("directional_bias") == 1 else 0
            bucket["sell"] += 1 if item.get("directional_bias") == -1 else 0
            bucket["quality"] += _safe_float(item.get("quality"), 0) or 0
            bucket["volatility"] += _safe_float(item.get("volatility"), 0) or 0
            bucket["momentum"] += abs(_safe_float(item.get("directional_bias"), 0) or 0)

        summary = {}
        total_bias = 0
        high_vol_groups = 0
        crowded_groups = 0
        for group, bucket in groups.items():
            count = max(1, int(bucket["signals"]))
            bias = bucket["buy"] - bucket["sell"]
            total_bias += bias
            avg_quality = bucket["quality"] / count
            avg_vol = bucket["volatility"] / count
            high_vol_groups += 1 if avg_vol >= 65 else 0
            crowded_groups += 1 if abs(bias) >= max(2, count * 0.55) else 0
            summary[group] = {
                "signals": count,
                "directional_bias": bias,
                "average_quality": round(avg_quality, 1),
                "average_volatility": round(avg_vol, 1),
                "correlated_momentum": round(min(100.0, abs(bias) / count * 100.0), 1),
                "rotation": "inflow" if bias > 0 else "outflow" if bias < 0 else "balanced",
            }

        risk_on_groups = sum(1 for group in ("crypto", "india_it", "india_equity", "general") if summary.get(group, {}).get("directional_bias", 0) > 0)
        risk_off_groups = sum(1 for group in ("forex", "india_banks") if summary.get(group, {}).get("directional_bias", 0) < 0)
        risk_mode = "risk_on" if risk_on_groups >= 2 and total_bias > 0 else "risk_off" if total_bias < -1 or high_vol_groups >= 2 else "mixed"
        liquidity = "deteriorating" if high_vol_groups >= 2 or crowded_groups >= 2 else "stable" if recent else "unknown"
        return {
            "risk_mode": risk_mode,
            "liquidity_shift": liquidity,
            "sector_rotation": summary,
            "correlation_pressure": round(min(100.0, crowded_groups * 28.0 + high_vol_groups * 14.0), 1),
            "cross_asset_momentum": round(min(100.0, abs(total_bias) / max(1, len(recent)) * 100.0), 1),
            "observed_markets": sorted(summary.keys()),
        }

    @staticmethod
    def _institutional_market_state(vision: Dict, signal_payload: Dict, context: Dict) -> Dict:
        regime = context.get("market_regime") or {}
        probabilities = signal_payload.get("probabilities") or {}
        quality = _safe_float((signal_payload.get("risk_adjusted") or {}).get("opportunity_quality"), 0) or 0
        volatility = _safe_float(signal_payload.get("volatility_score"), regime.get("volatility") or 0) or 0
        trend_strength = _safe_float(vision.get("trend_strength"), regime.get("trend_strength") or 0) or 0
        reversal = _safe_float(probabilities.get("reversal"), 0) or 0
        continuation = _safe_float(probabilities.get("continuation"), 0) or 0
        fake = _safe_float(probabilities.get("fake_breakout"), 0) or 0
        if volatility >= 82 and reversal >= 62:
            state = "panic"
        elif quality >= 78 and continuation >= 72 and volatility >= 55:
            state = "euphoria"
        elif regime.get("type") == "breakout" or (continuation >= 68 and trend_strength >= 24):
            state = "expansion"
        elif regime.get("type") in {"low_volatility", "ranging"} and volatility <= 32:
            state = "contraction"
        elif trend_strength >= 18 and fake < 48 and quality >= 58:
            state = "accumulation"
        elif reversal >= 58 or fake >= 62:
            state = "distribution"
        else:
            state = "transition"
        confidence = min(100.0, abs(continuation - reversal) * 0.38 + quality * 0.34 + max(0.0, 100.0 - fake) * 0.18)
        return {
            "state": state,
            "confidence": round(confidence, 1),
            "drivers": {
                "quality": round(quality, 1),
                "volatility": round(volatility, 1),
                "trend_strength": round(trend_strength, 1),
                "continuation": round(continuation, 1),
                "reversal": round(reversal, 1),
                "fake_breakout": round(fake, 1),
            },
        }

    def _strategic_environment_scoring(self, cross_market: Dict, market_state: Dict) -> Dict:
        recent = list(self._market_memory)[-40:]
        avg_quality = sum(_safe_float(item.get("quality"), 0) or 0 for item in recent) / max(1, len(recent))
        avg_consensus = sum(_safe_float(item.get("consensus"), 0) or 0 for item in recent) / max(1, len(recent))
        signal_count = sum(1 for item in recent if item.get("signal") in {"BUY", "SELL"})
        trend_health = min(100.0, avg_consensus * 0.54 + cross_market.get("cross_asset_momentum", 0) * 0.28)
        opportunity_density = min(100.0, signal_count / max(1, len(recent)) * 100.0)
        risk_environment = min(100.0, cross_market.get("correlation_pressure", 0) * 0.46 + (100.0 - market_state.get("confidence", 0)) * 0.22)
        reliability = sum(_safe_float(item.get("execution"), 0) or 0 for item in recent) / max(1, len(recent))
        quality = max(0.0, min(100.0, avg_quality * 0.34 + trend_health * 0.24 + reliability * 0.22 + max(0.0, 100.0 - risk_environment) * 0.20))
        return {
            "overall_market_quality": round(quality, 1),
            "trend_health": round(trend_health, 1),
            "opportunity_density": round(opportunity_density, 1),
            "risk_environment": round(risk_environment, 1),
            "global_signal_reliability": round(reliability, 1),
            "environment": "high_quality" if quality >= 74 else "selective" if quality >= 56 else "poor",
        }

    def _strategy_environment_matching(self, context: Dict, environment: Dict, market_state: Dict) -> Dict:
        regime = (context.get("market_regime") or {}).get("type")
        state = market_state.get("state")
        risk = _safe_float(environment.get("risk_environment"), 0) or 0
        preferred = []
        suppressed = []
        if regime in {"trending", "breakout"} or state == "expansion":
            preferred.extend(["trend", "swing"])
            suppressed.append("reversal")
        if regime in {"ranging", "low_volatility", "contraction"} or state in {"contraction", "accumulation"}:
            preferred.extend(["conservative", "reversal"])
            suppressed.extend(["aggressive", "trend"])
        if risk >= 68 or state in {"panic", "distribution"}:
            preferred.append("conservative")
            suppressed.extend(["aggressive", "breakout"])
        if state == "euphoria":
            preferred.append("scalping")
            suppressed.append("swing")
        active_strategy = self.strategy_mode
        alignment = "aligned" if active_strategy in preferred or not preferred else "conflict" if active_strategy in suppressed else "neutral"
        return {
            "active_strategy": active_strategy,
            "preferred_strategies": list(dict.fromkeys(preferred)) or ["conservative"],
            "suppressed_strategies": list(dict.fromkeys(suppressed)),
            "alignment": alignment,
            "recommendation": "continue" if alignment == "aligned" else "reduce_size" if alignment == "neutral" else "suppress_or_switch",
        }

    @staticmethod
    def _strategic_planner(environment: Dict, matching: Dict, cross_market: Dict, market_state: Dict) -> Dict:
        quality = _safe_float(environment.get("overall_market_quality"), 0) or 0
        risk = _safe_float(environment.get("risk_environment"), 0) or 0
        state = market_state.get("state")
        if risk >= 75 or state == "panic":
            stance = "no_trade_conditions"
            exposure = "minimal"
        elif quality >= 76 and matching.get("alignment") == "aligned" and cross_market.get("risk_mode") != "risk_off":
            stance = "aggressive_mode"
            exposure = "increased"
        elif quality >= 58:
            stance = "increased_selectivity"
            exposure = "moderate"
        else:
            stance = "conservative_mode"
            exposure = "reduced"
        return {
            "recommended_stance": stance,
            "exposure": exposure,
            "selectivity": "very_high" if stance in {"no_trade_conditions", "conservative_mode"} else "high" if stance == "increased_selectivity" else "normal",
            "reason": f"{environment.get('environment')} environment with {cross_market.get('risk_mode')} cross-market behavior",
        }

    @staticmethod
    def _global_risk_awareness(cross_market: Dict, environment: Dict, market_state: Dict) -> Dict:
        correlation = _safe_float(cross_market.get("correlation_pressure"), 0) or 0
        risk = _safe_float(environment.get("risk_environment"), 0) or 0
        unstable = correlation >= 70 or risk >= 72 or market_state.get("state") in {"panic", "distribution"}
        return {
            "unstable_global_conditions": unstable,
            "dangerous_correlation": correlation >= 70,
            "liquidity_conditions": cross_market.get("liquidity_shift"),
            "aggressiveness_multiplier": 0.55 if unstable else 0.78 if risk >= 58 else 1.0,
            "risk_notes": [
                note for note in [
                    "Correlation pressure elevated" if correlation >= 70 else None,
                    "Liquidity conditions deteriorating" if cross_market.get("liquidity_shift") == "deteriorating" else None,
                    f"Market state {market_state.get('state')}" if unstable else None,
                ] if note
            ],
        }

    @staticmethod
    def _strategic_market_narrative(cross_market: Dict, market_state: Dict, environment: Dict, matching: Dict) -> Dict:
        rotation = cross_market.get("sector_rotation") or {}
        leaders = sorted(rotation.items(), key=lambda item: item[1].get("average_quality", 0), reverse=True)
        leader = leaders[0][0] if leaders else "market"
        risk_mode = cross_market.get("risk_mode")
        state = market_state.get("state")
        if leader == "crypto" and risk_mode != "risk_on":
            headline = "Crypto risk appetite weakening"
        elif leader in {"india_it", "general"} and risk_mode == "risk_on":
            headline = "Growth and AI-linked momentum leading risk appetite"
        elif state == "distribution":
            headline = "Defensive rotation and distribution pressure detected"
        elif state == "expansion":
            headline = "Volatility expansion regime active"
        else:
            headline = f"{state} market state with {risk_mode} behavior"
        return {
            "headline": headline,
            "summary": (
                f"{headline}. Cross-market pressure is {cross_market.get('correlation_pressure')}%, "
                f"market quality is {environment.get('overall_market_quality')}%, and strategy alignment is {matching.get('alignment')}."
            ),
            "dominant_market_behavior": state,
            "why": [
                f"Risk mode: {risk_mode}",
                f"Liquidity: {cross_market.get('liquidity_shift')}",
                f"Preferred strategies: {', '.join(matching.get('preferred_strategies') or [])}",
            ],
        }

    @staticmethod
    def _narrative_confidence(cross_market: Dict, environment: Dict, market_state: Dict, matching: Dict) -> Dict:
        market = _safe_float(market_state.get("confidence"), 0) or 0
        regime = _safe_float(environment.get("trend_health"), 0) or 0
        strategy = 78.0 if matching.get("alignment") == "aligned" else 54.0 if matching.get("alignment") == "neutral" else 34.0
        macro = max(0.0, 100.0 - (_safe_float(cross_market.get("correlation_pressure"), 0) or 0) * 0.38)
        overall = market * 0.32 + regime * 0.24 + strategy * 0.22 + macro * 0.22
        return {
            "overall": round(overall, 1),
            "market_narrative": round(market, 1),
            "regime_classification": round(regime, 1),
            "strategy_alignment": round(strategy, 1),
            "macro_direction": round(macro, 1),
        }

    def _autonomous_research_engine(self, cross_market: Dict, market_state: Dict, environment: Dict, matching: Dict) -> Dict:
        recent = list(self._market_memory)[-100:]
        transitions = sum(1 for left, right in zip(recent, recent[1:]) if left.get("state") != right.get("state"))
        recurring = self._recurring_market_structures(recent)
        weakening = []
        if environment.get("environment") == "poor":
            weakening.append("global_signal_quality")
        if "breakout" in matching.get("suppressed_strategies", []):
            weakening.append("breakout_environment")
        themes = []
        if cross_market.get("risk_mode") == "risk_on":
            themes.append("risk_asset_momentum")
        if market_state.get("state") in {"accumulation", "expansion"}:
            themes.append("trend_continuation_opportunities")
        if cross_market.get("liquidity_shift") == "deteriorating":
            themes.append("liquidity_risk")
        summary = f"{market_state.get('state')} state with {len(themes)} emerging themes and {transitions} recent regime transitions"
        return {
            "summary": summary,
            "publish_summary": self.frame_count % 8 == 0 or transitions >= 4,
            "regime_transitions": transitions,
            "recurring_patterns": recurring,
            "emerging_themes": themes,
            "weakening_strategy_environments": weakening,
            "strategic_warnings": matching.get("suppressed_strategies", [])[:4],
        }

    @staticmethod
    def _recurring_market_structures(recent: List[Dict]) -> List[str]:
        counts: Dict[str, int] = {}
        for item in recent[-60:]:
            key = f"{item.get('state') or 'unknown'}:{item.get('regime') or 'unknown'}"
            counts[key] = counts.get(key, 0) + 1
        return [key for key, count in sorted(counts.items(), key=lambda pair: pair[1], reverse=True)[:5] if count >= 2]

    def _long_horizon_intelligence(self) -> Dict:
        recent = list(self._market_memory)[-240:]
        if not recent:
            return {"multi_session_trend": "unknown", "regime_persistence": 0, "momentum_decay": 0.0}
        states = [item.get("state") for item in recent if item.get("state")]
        dominant = max(set(states), key=states.count) if states else "unknown"
        persistence = 0
        for item in reversed(recent):
            if item.get("state") == dominant:
                persistence += 1
            else:
                break
        first_quality = sum((_safe_float(item.get("quality"), 0) or 0) for item in recent[: max(1, len(recent) // 3)]) / max(1, len(recent[: max(1, len(recent) // 3)]))
        last_quality = sum((_safe_float(item.get("quality"), 0) or 0) for item in recent[-max(1, len(recent) // 3):]) / max(1, len(recent[-max(1, len(recent) // 3):]))
        return {
            "multi_session_trend": dominant,
            "multi_day_behavior": "improving" if last_quality > first_quality + 5 else "decaying" if last_quality < first_quality - 5 else "stable",
            "regime_persistence": persistence,
            "momentum_decay": round(max(0.0, first_quality - last_quality), 1),
        }

    def _autonomous_intelligence_summaries(self, narrative: Dict, research: Dict, plan: Dict, risk: Dict) -> Dict:
        return {
            "market_summary": narrative.get("summary"),
            "opportunity_summary": research.get("summary"),
            "strategic_warning": "; ".join(risk.get("risk_notes") or research.get("strategic_warnings") or []) or None,
            "regime_transition_alert": research.get("regime_transitions", 0) >= 4,
            "recent_research": list(self._research_summaries)[-5:],
            "planner_action": plan.get("recommended_stance"),
        }

    def _long_term_self_evaluation(self) -> Dict:
        outcomes = list(self._outcome_memory)
        calibration_points = list(self._confidence_memory)[-80:]
        if not outcomes:
            return {"model_drift": "unknown", "calibration_stability": "forming", "long_term_strategy_performance": {}}
        recent = outcomes[-40:]
        older = outcomes[:-40] or recent
        recent_win = sum(1 for item in recent if item.get("win")) / max(1, len(recent)) * 100.0
        older_win = sum(1 for item in older if item.get("win")) / max(1, len(older)) * 100.0
        drift = recent_win - older_win
        if len(calibration_points) >= 8:
            avg = sum(calibration_points) / len(calibration_points)
            variance = sum((point - avg) ** 2 for point in calibration_points) / len(calibration_points)
            stability = "stable" if variance < 70 else "volatile"
        else:
            stability = "forming"
        return {
            "model_drift": "positive" if drift > 7 else "negative" if drift < -7 else "neutral",
            "drift_delta": round(drift, 1),
            "calibration_stability": stability,
            "long_term_strategy_performance": self._performance_by_key("strategy", outcomes[-120:]),
        }

    def _autonomous_market_memory(self) -> Dict:
        recent = list(self._market_memory)[-160:]
        failed_envs = []
        successful_envs = []
        for state in sorted({item.get("state") for item in recent if item.get("state")}):
            items = [item for item in recent if item.get("state") == state]
            avg_quality = sum(_safe_float(item.get("quality"), 0) or 0 for item in items) / max(1, len(items))
            if avg_quality >= 66:
                successful_envs.append(state)
            elif avg_quality <= 44:
                failed_envs.append(state)
        return {
            "recurring_market_structures": self._recurring_market_structures(recent),
            "historical_regime_shifts": [item for item in list(self._market_memory)[-20:] if item.get("state")],
            "failed_market_environments": failed_envs[:5],
            "successful_strategic_environments": successful_envs[:5],
        }

    def _cognitive_architecture_engine(self, vision: Dict, screen_text: Dict, signal_payload: Dict, indicators: Dict) -> Dict:
        agents = self._specialized_agent_council(vision, screen_text, signal_payload, indicators)
        orchestration = self._modular_agent_orchestration(signal_payload, agents)
        consensus = self._internal_consensus_engine(agents, orchestration)
        hierarchy = self._hierarchical_cognition(signal_payload, agents, consensus)
        conflicts = self._cognitive_conflict_detection(signal_payload, agents, consensus)
        debate = self._autonomous_debate_system(signal_payload, agents, consensus)
        uncertainty = self._uncertainty_intelligence(signal_payload, consensus, conflicts)
        memory = self._cognitive_memory_architecture(agents)
        reflection = self._self_reflection_engine(memory, uncertainty)
        adaptation = self._autonomous_agent_adaptation(agents, memory, uncertainty)
        strategic_consensus = self._strategic_consensus_scoring(signal_payload, consensus, uncertainty, adaptation)
        diagnostics = self._cognitive_diagnostics_overlay(agents, consensus, conflicts, uncertainty, strategic_consensus)
        decision = self._cognitive_final_decision(signal_payload, strategic_consensus, uncertainty, conflicts)

        self._agent_memory.append({
            "timestamp": _utc_now(),
            "frame": self.frame_count,
            "symbol": screen_text.get("symbol") or vision.get("detected_symbol"),
            "signal": signal_payload.get("signal"),
            "consensus": consensus.get("consensus_score"),
            "uncertainty": uncertainty.get("level"),
            "dominant_agent": diagnostics.get("dominant_agent"),
            "final_signal": decision.get("final_signal"),
        })
        if reflection.get("publish_reflection"):
            self._cognitive_reflections.append({
                "timestamp": _utc_now(),
                "frame": self.frame_count,
                "summary": reflection.get("summary"),
                "weak_agents": reflection.get("drifting_agents"),
                "best_agents": reflection.get("best_agents"),
            })

        return {
            "specialized_agents": agents,
            "agent_orchestration": orchestration,
            "internal_consensus": consensus,
            "hierarchical_cognition": hierarchy,
            "cognitive_conflicts": conflicts,
            "autonomous_debate": debate,
            "uncertainty_intelligence": uncertainty,
            "cognitive_memory": memory,
            "self_reflection": reflection,
            "agent_adaptation": adaptation,
            "strategic_consensus": strategic_consensus,
            "cognitive_diagnostics": diagnostics,
            "cognitive_decision": decision,
        }

    def _specialized_agent_council(self, vision: Dict, screen_text: Dict, signal_payload: Dict, indicators: Dict) -> Dict:
        context = vision.get("context") or {}
        trend = vision.get("trend_intelligence") or {}
        probabilities = signal_payload.get("probabilities") or {}
        portfolio = signal_payload.get("portfolio_intelligence") or {}
        environment = signal_payload.get("strategic_environment") or {}
        market_state = signal_payload.get("institutional_market_state") or {}
        narrative = signal_payload.get("strategic_market_narrative") or {}
        execution = signal_payload.get("execution_quality") or {}
        confidence = _safe_float(signal_payload.get("confidence"), 50) or 50
        reliability = _safe_float(signal_payload.get("reliability"), 50) or 50
        trend_strength = _safe_float(vision.get("trend_strength"), 0) or 0
        volatility = _safe_float(signal_payload.get("volatility_score"), 40) or 40
        risk = _safe_float(signal_payload.get("risk_score"), 50) or 50
        continuation = _safe_float(probabilities.get("continuation"), 50) or 50
        reversal = _safe_float(probabilities.get("reversal"), 50) or 50
        fake = _safe_float(probabilities.get("fake_breakout"), 50) or 50

        def opinion(name: str, stance: str, score: float, confidence_score: float, layer: str, argument: str) -> Dict:
            return {
                "name": name,
                "enabled": True,
                "stance": stance,
                "score": round(max(0.0, min(100.0, score)), 1),
                "confidence": round(max(0.0, min(100.0, confidence_score)), 1),
                "layer": layer,
                "argument": argument,
            }

        signal = signal_payload.get("signal") or "HOLD"
        trend_stance = "BUY" if trend.get("short_trend") == "UP" else "SELL" if trend.get("short_trend") == "DOWN" else "HOLD"
        volatility_stance = "HOLD" if volatility >= 72 or fake >= 62 else signal
        macro_stance = "HOLD" if (signal_payload.get("global_risk_awareness") or {}).get("unstable_global_conditions") else signal
        strategy_stance = signal if (signal_payload.get("strategy_environment_match") or {}).get("alignment") != "conflict" else "HOLD"
        risk_stance = "HOLD" if risk >= 68 or portfolio.get("crowded_setup") else signal
        execution_stance = signal if (_safe_float(execution.get("score"), 0) or 0) >= 58 else "HOLD"

        agents = {
            "vision": opinion("Vision Agent", signal, reliability, min(100.0, (vision.get("chart_area", {}).get("confidence") or 0) * 100), "raw_perception", "Chart/OCR/candle evidence is usable" if vision.get("chart_detected") else "Perception quality is weak"),
            "trend": opinion("Trend Agent", trend_stance, trend_strength * 1.8, trend_strength * 1.6, "market_structure", f"Short trend is {trend.get('short_trend') or 'unknown'}"),
            "volatility": opinion("Volatility Agent", volatility_stance, max(0.0, 100.0 - volatility * 0.8 - fake * 0.25), max(0.0, 100.0 - volatility * 0.65), "market_structure", "Volatility supports execution" if volatility_stance != "HOLD" else "Volatility/fake-breakout risk argues for patience"),
            "liquidity": opinion("Liquidity Agent", "HOLD" if (signal_payload.get("cross_market_intelligence") or {}).get("liquidity_shift") == "deteriorating" else signal, max(0.0, 100.0 - fake * 0.7), 62.0, "market_structure", "Liquidity conditions are stable" if fake < 58 else "Liquidity quality is deteriorating"),
            "macro": opinion("Macro Agent", macro_stance, _safe_float(environment.get("overall_market_quality"), 50) or 50, _safe_float(signal_payload.get("narrative_confidence", {}).get("macro_direction"), 50) or 50, "strategic_reasoning", f"Market state is {market_state.get('state') or 'unknown'}"),
            "sentiment": opinion("Sentiment Agent", signal if continuation >= reversal else "HOLD", max(0.0, continuation - reversal * 0.3 + 38), confidence, "strategic_reasoning", "Risk appetite supports continuation" if continuation >= reversal else "Sentiment proxy favors caution"),
            "strategy": opinion("Strategy Agent", strategy_stance, _safe_float(environment.get("overall_market_quality"), confidence) or confidence, 70.0 if strategy_stance != "HOLD" else 45.0, "strategic_reasoning", f"Strategy alignment is {(signal_payload.get('strategy_environment_match') or {}).get('alignment') or 'unknown'}"),
            "risk": opinion("Risk Agent", risk_stance, max(0.0, 100.0 - risk - portfolio.get("confidence_penalty", 0)), max(0.0, 100.0 - risk), "strategic_reasoning", "Risk is acceptable" if risk_stance != "HOLD" else "Risk manager blocks aggressive action"),
            "execution": opinion("Execution Agent", execution_stance, _safe_float(execution.get("score"), 0) or 0, _safe_float((signal_payload.get("entry_timing") or {}).get("entry_quality"), 0) or 0, "execution_intelligence", f"Execution action is {(signal_payload.get('entry_timing') or {}).get('action') or 'unknown'}"),
            "portfolio": opinion("Portfolio Agent", "HOLD" if portfolio.get("crowded_setup") else signal, max(0.0, 100.0 - (_safe_float(portfolio.get("concentration_risk"), 0) or 0)), 68.0, "strategic_reasoning", "Portfolio concentration is acceptable" if not portfolio.get("crowded_setup") else "Crowded exposure detected"),
            "narrative": opinion("Narrative Agent", signal if (signal_payload.get("narrative_confidence") or {}).get("overall", 0) >= 55 else "HOLD", _safe_float((signal_payload.get("narrative_confidence") or {}).get("overall"), 0) or 0, _safe_float((signal_payload.get("narrative_confidence") or {}).get("market_narrative"), 0) or 0, "meta_orchestration", narrative.get("headline") or "Strategic narrative still forming"),
        }
        return agents

    def _modular_agent_orchestration(self, signal_payload: Dict, agents: Dict) -> Dict:
        base_weights = {
            "vision": 0.09,
            "trend": 0.11,
            "volatility": 0.08,
            "liquidity": 0.07,
            "macro": 0.10,
            "sentiment": 0.06,
            "strategy": 0.11,
            "risk": 0.13,
            "execution": 0.13,
            "portfolio": 0.07,
            "narrative": 0.05,
        }
        mode = self.strategy_mode
        if mode == "conservative":
            base_weights.update({"risk": 0.18, "portfolio": 0.10, "execution": 0.12, "sentiment": 0.04})
        elif mode == "aggressive":
            base_weights.update({"trend": 0.14, "execution": 0.15, "risk": 0.09, "sentiment": 0.08})
        elif mode == "trend":
            base_weights.update({"trend": 0.17, "strategy": 0.13, "volatility": 0.07})
        elif mode == "reversal":
            base_weights.update({"volatility": 0.11, "risk": 0.15, "trend": 0.08})
        adaptation = self._agent_performance_weights()
        weights = {}
        for name, weight in base_weights.items():
            weights[name] = round(weight * adaptation.get(name, 1.0), 4)
        total = sum(weights.values()) or 1.0
        weights = {name: round(value / total, 4) for name, value in weights.items()}
        enabled = {name: agent.get("enabled", True) for name, agent in agents.items()}
        return {
            "enabled_agents": enabled,
            "weights": weights,
            "strategy_mode": mode,
            "policy": "risk_weighted" if mode == "conservative" else "execution_weighted" if mode == "aggressive" else "balanced",
        }

    def _agent_performance_weights(self) -> Dict:
        recent = list(self._agent_memory)[-80:]
        if len(recent) < 12:
            return {}
        successful = [item for item in recent if item.get("final_signal") in {"BUY", "SELL"} and (_safe_float(item.get("consensus"), 0) or 0) >= 62]
        dominant_counts: Dict[str, int] = {}
        for item in successful:
            agent = item.get("dominant_agent")
            if agent:
                dominant_counts[agent] = dominant_counts.get(agent, 0) + 1
        return {agent: 1.12 if count >= 3 else 1.0 for agent, count in dominant_counts.items()}

    @staticmethod
    def _internal_consensus_engine(agents: Dict, orchestration: Dict) -> Dict:
        weights = orchestration.get("weights") or {}
        weighted = {"BUY": 0.0, "SELL": 0.0, "HOLD": 0.0}
        active = []
        for name, agent in agents.items():
            if not agent.get("enabled", True):
                continue
            stance = agent.get("stance") if agent.get("stance") in weighted else "HOLD"
            influence = weights.get(name, 0.0) * (_safe_float(agent.get("confidence"), 0) or 0) / 100.0
            weighted[stance] += influence
            active.append(stance)
        total = sum(weighted.values()) or 1.0
        distribution = {key: round(value / total * 100.0, 1) for key, value in weighted.items()}
        top = max(distribution, key=distribution.get)
        disagreement = 100.0 - distribution[top]
        opposing = min(distribution.get("BUY", 0), distribution.get("SELL", 0)) * 1.25
        uncertainty = min(100.0, disagreement * 0.72 + opposing)
        challengers = [name for name, agent in agents.items() if agent.get("stance") != top and agent.get("confidence", 0) >= 55]
        confirmers = [name for name, agent in agents.items() if agent.get("stance") == top]
        return {
            "consensus_signal": top,
            "consensus_score": round(distribution[top], 1),
            "disagreement_score": round(disagreement, 1),
            "uncertainty_score": round(uncertainty, 1),
            "distribution": distribution,
            "confirming_agents": confirmers,
            "challenging_agents": challengers,
            "agreement_state": "strong" if distribution[top] >= 68 else "mixed" if distribution[top] >= 50 else "fragmented",
        }

    @staticmethod
    def _hierarchical_cognition(signal_payload: Dict, agents: Dict, consensus: Dict) -> Dict:
        layers = {
            "layer_1_raw_perception": ["vision"],
            "layer_2_market_structure": ["trend", "volatility", "liquidity"],
            "layer_3_strategic_reasoning": ["macro", "sentiment", "strategy", "risk", "portfolio"],
            "layer_4_execution_intelligence": ["execution"],
            "layer_5_meta_orchestration": ["narrative"],
        }
        summary = {}
        for layer, names in layers.items():
            opinions = [agents[name] for name in names if name in agents]
            avg = sum(_safe_float(item.get("score"), 0) or 0 for item in opinions) / max(1, len(opinions))
            stances = [item.get("stance") for item in opinions]
            dominant = max(set(stances), key=stances.count) if stances else "HOLD"
            summary[layer] = {
                "dominant_stance": dominant,
                "average_score": round(avg, 1),
                "agents": names,
            }
        return {
            "layers": summary,
            "top_down_signal": consensus.get("consensus_signal"),
            "raw_signal": signal_payload.get("signal"),
        }

    @staticmethod
    def _cognitive_conflict_detection(signal_payload: Dict, agents: Dict, consensus: Dict) -> Dict:
        conflicts = []
        buy = consensus.get("distribution", {}).get("BUY", 0)
        sell = consensus.get("distribution", {}).get("SELL", 0)
        hold = consensus.get("distribution", {}).get("HOLD", 0)
        if buy >= 25 and sell >= 25:
            conflicts.append("bullish_bearish_agent_split")
        if hold >= 40 and signal_payload.get("signal") in {"BUY", "SELL"}:
            conflicts.append("risk_or_execution_agents_prefer_hold")
        if (signal_payload.get("strategy_environment_match") or {}).get("alignment") == "conflict":
            conflicts.append("weak_strategic_alignment")
        if (signal_payload.get("narrative_confidence") or {}).get("overall", 100) < 45:
            conflicts.append("unstable_narrative")
        if consensus.get("agreement_state") == "fragmented":
            conflicts.append("fragmented_agent_council")
        return {
            "conflicts": conflicts,
            "conflict_count": len(conflicts),
            "aggressiveness_penalty": round(min(35.0, len(conflicts) * 8.0 + consensus.get("uncertainty_score", 0) * 0.12), 1),
            "contradictory_agents": consensus.get("challenging_agents", []),
        }

    @staticmethod
    def _autonomous_debate_system(signal_payload: Dict, agents: Dict, consensus: Dict) -> Dict:
        bullish = [agent for agent in agents.values() if agent.get("stance") == "BUY"]
        bearish = [agent for agent in agents.values() if agent.get("stance") == "SELL"]
        cautious = [agent for agent in agents.values() if agent.get("stance") == "HOLD"]
        def strongest(items: List[Dict]) -> Dict:
            if not items:
                return {"agent": None, "argument": "No agent advanced this side", "score": 0}
            item = max(items, key=lambda agent: (_safe_float(agent.get("score"), 0) or 0) + (_safe_float(agent.get("confidence"), 0) or 0))
            return {"agent": item.get("name"), "argument": item.get("argument"), "score": item.get("score")}
        strongest_side = max(
            [("bullish", strongest(bullish)), ("bearish", strongest(bearish)), ("cautious", strongest(cautious))],
            key=lambda pair: pair[1].get("score", 0),
        )
        weakest_side = min(
            [("bullish", strongest(bullish)), ("bearish", strongest(bearish)), ("cautious", strongest(cautious))],
            key=lambda pair: pair[1].get("score", 0),
        )
        return {
            "bullish_argument": strongest(bullish),
            "bearish_argument": strongest(bearish),
            "caution_argument": strongest(cautious),
            "strongest_argument": {"side": strongest_side[0], **strongest_side[1]},
            "weakest_argument": {"side": weakest_side[0], **weakest_side[1]},
            "confidence_justification": f"{consensus.get('agreement_state')} agreement with {consensus.get('uncertainty_score')}% uncertainty",
        }

    @staticmethod
    def _uncertainty_intelligence(signal_payload: Dict, consensus: Dict, conflicts: Dict) -> Dict:
        uncertainty = _safe_float(consensus.get("uncertainty_score"), 0) or 0
        conflict_penalty = conflicts.get("conflict_count", 0) * 9.0
        market_uncertainty = 100.0 - (_safe_float((signal_payload.get("institutional_market_state") or {}).get("confidence"), 50) or 50)
        level_score = min(100.0, uncertainty * 0.58 + conflict_penalty + market_uncertainty * 0.20)
        if level_score >= 70:
            level = "high"
        elif level_score >= 48:
            level = "moderate"
        else:
            level = "low"
        return {
            "level": level,
            "score": round(level_score, 1),
            "prefer_hold": level in {"high", "moderate"} and consensus.get("consensus_signal") == "HOLD",
            "market_structure_clarity": round(max(0.0, 100.0 - level_score), 1),
            "reason": "Agent disagreement and market ambiguity elevated" if level != "low" else "Agent council is sufficiently aligned",
        }

    def _cognitive_memory_architecture(self, agents: Dict) -> Dict:
        recent = list(self._agent_memory)[-120:]
        agent_summary = {}
        for name, agent in agents.items():
            influenced = [item for item in recent if item.get("dominant_agent") == name]
            avg_consensus = sum(_safe_float(item.get("consensus"), 0) or 0 for item in influenced) / max(1, len(influenced))
            agent_summary[name] = {
                "local_memory_count": len(influenced),
                "historical_performance": round(avg_consensus, 1),
                "confidence_evolution": "forming" if len(influenced) < 4 else "stable" if avg_consensus >= 58 else "weakening",
                "regime_specialization": agent.get("layer"),
            }
        return {
            "agents": agent_summary,
            "recent_cognitive_events": recent[-8:],
        }

    def _self_reflection_engine(self, memory: Dict, uncertainty: Dict) -> Dict:
        agents = memory.get("agents") or {}
        ranked = sorted(agents.items(), key=lambda pair: pair[1].get("historical_performance", 0), reverse=True)
        best = [name for name, _ in ranked[:3]]
        drifting = [name for name, item in ranked if item.get("confidence_evolution") == "weakening"][:4]
        failing_patterns = []
        if uncertainty.get("level") == "high":
            failing_patterns.append("high_uncertainty_reasoning")
        if len(drifting) >= 2:
            failing_patterns.append("agent_drift_cluster")
        return {
            "summary": f"{len(best)} agents leading; uncertainty is {uncertainty.get('level')}",
            "best_agents": best,
            "drifting_agents": drifting,
            "failing_reasoning_patterns": failing_patterns,
            "publish_reflection": self.frame_count % 10 == 0 or bool(failing_patterns),
            "recent_reflections": list(self._cognitive_reflections)[-5:],
        }

    @staticmethod
    def _autonomous_agent_adaptation(agents: Dict, memory: Dict, uncertainty: Dict) -> Dict:
        adjusted = {}
        suppressed = []
        elevated = []
        for name, agent in agents.items():
            perf = (memory.get("agents") or {}).get(name, {}).get("historical_performance", 50)
            multiplier = 1.0
            if perf >= 66 and uncertainty.get("level") != "high":
                multiplier = 1.12
                elevated.append(name)
            elif perf < 42 or (agent.get("stance") != "HOLD" and uncertainty.get("level") == "high"):
                multiplier = 0.72
                suppressed.append(name)
            adjusted[name] = round(multiplier, 2)
        return {
            "influence_multipliers": adjusted,
            "suppressed_agents": suppressed,
            "elevated_agents": elevated,
            "adaptation_reason": "Uncertainty-aware specialist rebalancing",
        }

    @staticmethod
    def _strategic_consensus_scoring(signal_payload: Dict, consensus: Dict, uncertainty: Dict, adaptation: Dict) -> Dict:
        base = _safe_float(consensus.get("consensus_score"), 0) or 0
        quality = _safe_float((signal_payload.get("quality_tier") or {}).get("score"), 0) or 0
        strategic = _safe_float((signal_payload.get("strategic_environment") or {}).get("overall_market_quality"), 50) or 50
        execution = _safe_float((signal_payload.get("execution_quality") or {}).get("score"), 50) or 50
        uncertainty_penalty = _safe_float(uncertainty.get("score"), 0) or 0
        score = base * 0.34 + quality * 0.20 + strategic * 0.18 + execution * 0.18 - uncertainty_penalty * 0.22
        if adaptation.get("suppressed_agents"):
            score -= min(10.0, len(adaptation.get("suppressed_agents") or []) * 2.5)
        final = max(0.0, min(100.0, score))
        return {
            "score": round(final, 1),
            "signal": consensus.get("consensus_signal"),
            "regime_alignment": (signal_payload.get("strategy_environment_match") or {}).get("alignment"),
            "portfolio_alignment": "blocked" if (signal_payload.get("portfolio_intelligence") or {}).get("crowded_setup") else "clear",
            "uncertainty_suppression": round(uncertainty_penalty, 1),
            "decision_quality": "institutional" if final >= 72 else "selective" if final >= 55 else "insufficient",
        }

    @staticmethod
    def _cognitive_diagnostics_overlay(agents: Dict, consensus: Dict, conflicts: Dict, uncertainty: Dict, strategic_consensus: Dict) -> Dict:
        ranked = sorted(
            agents.items(),
            key=lambda pair: (_safe_float(pair[1].get("score"), 0) or 0) * (_safe_float(pair[1].get("confidence"), 0) or 0),
            reverse=True,
        )
        dominant = ranked[0][0] if ranked else None
        return {
            "agent_agreement_map": {name: agent.get("stance") for name, agent in agents.items()},
            "uncertainty_level": uncertainty.get("level"),
            "strategic_alignment": strategic_consensus.get("regime_alignment"),
            "narrative_conflicts": [item for item in conflicts.get("conflicts", []) if "narrative" in item or "strategic" in item],
            "dominant_agent": dominant,
            "dominant_agent_name": agents.get(dominant, {}).get("name") if dominant else None,
            "cognitive_state": "clear" if uncertainty.get("level") == "low" and consensus.get("agreement_state") == "strong" else "contested" if conflicts.get("conflict_count") else "deliberating",
        }

    @staticmethod
    def _cognitive_final_decision(signal_payload: Dict, strategic_consensus: Dict, uncertainty: Dict, conflicts: Dict) -> Dict:
        original = signal_payload.get("signal") or "HOLD"
        consensus_signal = strategic_consensus.get("signal") or original
        score = _safe_float(strategic_consensus.get("score"), 0) or 0
        final_signal = original
        reason = "Cognitive council confirmed the existing signal"
        if uncertainty.get("level") == "high" or score < 46:
            final_signal = "HOLD"
            reason = "Cognitive council suppressed action due to uncertainty"
        elif consensus_signal == "HOLD" and original in {"BUY", "SELL"} and conflicts.get("conflict_count", 0) >= 2:
            final_signal = "HOLD"
            reason = "Specialist agents challenged the directional setup"
        elif consensus_signal in {"BUY", "SELL"} and score >= 64:
            final_signal = consensus_signal
            reason = "Weighted specialist consensus supports action"
        final_confidence = max(30.0, min(95.0, (_safe_float(signal_payload.get("confidence"), 50) or 50) * (0.72 + score / 250.0)))
        return {
            "original_signal": original,
            "final_signal": final_signal,
            "final_confidence": round(final_confidence, 1),
            "reason": reason,
            "suppressed": original != final_signal and final_signal == "HOLD",
        }

    def _strategic_simulation_engine(self, vision: Dict, screen_text: Dict, signal_payload: Dict, indicators: Dict) -> Dict:
        worlds = self._probabilistic_world_modeling(vision, signal_payload)
        branches = self._scenario_branching_architecture(worlds, signal_payload)
        counterfactuals = self._counterfactual_reasoning(signal_payload, worlds)
        chain_reactions = self._predictive_chain_reaction_intelligence(signal_payload, worlds)
        forecast = self._strategic_forecast_horizon(signal_payload, worlds, branches)
        council = self._autonomous_simulation_council(signal_payload, worlds, counterfactuals)
        resilience = self._strategic_resilience_scoring(signal_payload, worlds, chain_reactions)
        confidence_map = self._dynamic_future_confidence_map(worlds, branches, forecast)
        predictive_memory = self._predictive_memory_system(worlds, forecast)
        macro_events = self._macro_event_anticipation(signal_payload, worlds)
        instability = self._strategic_instability_engine(signal_payload, worlds, chain_reactions)
        foresight = self._strategic_foresight_summaries(worlds, forecast, instability, resilience)
        adaptation = self._autonomous_future_adaptation(signal_payload, instability, resilience, forecast)

        dominant = max(worlds, key=lambda item: _safe_float(item.get("probability"), 0) or 0) if worlds else {}
        self._forecast_memory.append({
            "timestamp": _utc_now(),
            "frame": self.frame_count,
            "symbol": screen_text.get("symbol") or vision.get("detected_symbol"),
            "dominant_world": dominant.get("world"),
            "probability": dominant.get("probability"),
            "forecast_signal": forecast.get("short_term", {}).get("bias"),
            "instability": instability.get("strategic_instability"),
            "regime": (vision.get("context") or {}).get("market_regime", {}).get("type"),
        })

        return {
            "future_state_simulation": {
                "world_states": worlds,
                "dominant_path": dominant,
                "branches": branches,
            },
            "probabilistic_world_model": worlds,
            "scenario_branches": branches,
            "counterfactuals": counterfactuals,
            "chain_reaction_intelligence": chain_reactions,
            "strategic_forecast": forecast,
            "simulation_council": council,
            "strategic_resilience": resilience,
            "future_confidence_map": confidence_map,
            "predictive_memory": predictive_memory,
            "macro_event_anticipation": macro_events,
            "strategic_instability": instability,
            "strategic_foresight": foresight,
            "future_adaptation": adaptation,
        }

    def _probabilistic_world_modeling(self, vision: Dict, signal_payload: Dict) -> List[Dict]:
        probabilities = signal_payload.get("probabilities") or {}
        environment = signal_payload.get("strategic_environment") or {}
        cross_market = signal_payload.get("cross_market_intelligence") or {}
        state = (signal_payload.get("institutional_market_state") or {}).get("state")
        uncertainty = _safe_float((signal_payload.get("uncertainty_intelligence") or {}).get("score"), 35) or 35
        continuation = _safe_float(probabilities.get("continuation"), 50) or 50
        reversal = _safe_float(probabilities.get("reversal"), 35) or 35
        fake = _safe_float(probabilities.get("fake_breakout"), 35) or 35
        vol = _safe_float(probabilities.get("volatility_expansion"), signal_payload.get("volatility_score") or 40) or 40
        quality = _safe_float(environment.get("overall_market_quality"), 50) or 50
        liquidity_bad = 18.0 if cross_market.get("liquidity_shift") == "deteriorating" else 0.0
        worlds = [
            {
                "world": "slow_trend_continuation_world",
                "probability": continuation * 0.48 + quality * 0.22 + max(0.0, 100.0 - uncertainty) * 0.18,
                "bias": signal_payload.get("signal") if signal_payload.get("signal") in {"BUY", "SELL"} else "HOLD",
                "description": "Trend extends gradually with manageable volatility",
            },
            {
                "world": "high_volatility_breakout_world",
                "probability": vol * 0.38 + continuation * 0.26 + (_safe_float(signal_payload.get("breakout_probability"), 0) or 0) * 0.22,
                "bias": signal_payload.get("signal") if signal_payload.get("signal") in {"BUY", "SELL"} else "HOLD",
                "description": "Breakout chain accelerates with wider ranges",
            },
            {
                "world": "macro_reversal_world",
                "probability": reversal * 0.48 + fake * 0.22 + uncertainty * 0.18,
                "bias": "SELL" if signal_payload.get("signal") == "BUY" else "BUY" if signal_payload.get("signal") == "SELL" else "HOLD",
                "description": "Macro or regime pressure reverses the current setup",
            },
            {
                "world": "liquidity_contraction_world",
                "probability": fake * 0.32 + vol * 0.22 + liquidity_bad + uncertainty * 0.18,
                "bias": "HOLD",
                "description": "Liquidity quality fades and execution risk rises",
            },
            {
                "world": "sideways_consolidation_world",
                "probability": max(0.0, 100.0 - max(continuation, reversal, vol)) * 0.62 + uncertainty * 0.24,
                "bias": "HOLD",
                "description": "Market absorbs pressure without directional follow-through",
            },
            {
                "world": "risk_off_cascade_world",
                "probability": reversal * 0.26 + vol * 0.24 + (_safe_float(cross_market.get("correlation_pressure"), 0) or 0) * 0.34,
                "bias": "HOLD",
                "description": "Correlation rises and weakness propagates across related markets",
            },
        ]
        if state in {"panic", "distribution"}:
            worlds[-1]["probability"] += 14.0
            worlds[2]["probability"] += 9.0
        total = sum(max(1.0, item["probability"]) for item in worlds) or 1.0
        normalized = []
        for item in worlds:
            probability = max(1.0, item["probability"]) / total * 100.0
            normalized.append({**item, "probability": round(probability, 1), "confidence": round(max(8.0, min(94.0, 100.0 - uncertainty * 0.42 + probability * 0.18)), 1)})
        return sorted(normalized, key=lambda item: item["probability"], reverse=True)

    @staticmethod
    def _scenario_branching_architecture(worlds: List[Dict], signal_payload: Dict) -> Dict:
        branches = []
        for index, world in enumerate(worlds[:5]):
            probability = _safe_float(world.get("probability"), 0) or 0
            branch_risk = 100.0 - (_safe_float(world.get("confidence"), 0) or 0)
            branches.append({
                "id": f"path_{index + 1}",
                "world": world.get("world"),
                "bias": world.get("bias"),
                "path_confidence": round(max(0.0, min(100.0, probability * 0.64 + world.get("confidence", 0) * 0.36)), 1),
                "branch_risk": round(branch_risk, 1),
                "strategic_path": "press" if world.get("bias") in {"BUY", "SELL"} and probability >= 28 else "defend" if branch_risk >= 52 else "observe",
            })
        return {
            "branches": branches,
            "best_path": branches[0] if branches else None,
            "alternative_outcomes": branches[1:],
            "path_comparison": "concentrated" if branches and branches[0].get("path_confidence", 0) >= 58 else "wide_distribution",
        }

    @staticmethod
    def _counterfactual_reasoning(signal_payload: Dict, worlds: List[Dict]) -> Dict:
        lookup = {item.get("world"): item for item in worlds}
        breakout_fail = lookup.get("liquidity_contraction_world", {})
        volatility_shock = lookup.get("high_volatility_breakout_world", {})
        macro_reverse = lookup.get("macro_reversal_world", {})
        risk_cascade = lookup.get("risk_off_cascade_world", {})
        return {
            "what_if_breakout_fails": {
                "probability": breakout_fail.get("probability"),
                "impact": "downgrade_to_hold" if (breakout_fail.get("probability") or 0) >= 18 else "monitor",
            },
            "what_if_volatility_expands": {
                "probability": volatility_shock.get("probability"),
                "impact": "tighten_trailing_protection" if (volatility_shock.get("probability") or 0) >= 22 else "normal",
            },
            "what_if_macro_sentiment_reverses": {
                "probability": macro_reverse.get("probability"),
                "impact": "reduce_exposure" if (macro_reverse.get("probability") or 0) >= 20 else "watch",
            },
            "what_if_liquidity_disappears": {
                "probability": risk_cascade.get("probability"),
                "impact": "defensive_mode" if (risk_cascade.get("probability") or 0) >= 18 else "observe",
            },
        }

    @staticmethod
    def _predictive_chain_reaction_intelligence(signal_payload: Dict, worlds: List[Dict]) -> Dict:
        cross_market = signal_payload.get("cross_market_intelligence") or {}
        correlation = _safe_float(cross_market.get("correlation_pressure"), 0) or 0
        vol_world = next((item for item in worlds if item.get("world") == "high_volatility_breakout_world"), {})
        cascade_world = next((item for item in worlds if item.get("world") == "risk_off_cascade_world"), {})
        propagation = min(100.0, correlation * 0.46 + (_safe_float(vol_world.get("probability"), 0) or 0) * 0.54 + (_safe_float(cascade_world.get("probability"), 0) or 0) * 0.62)
        return {
            "correlated_market_reaction": round(correlation, 1),
            "sector_contagion": round(min(100.0, propagation * 0.72), 1),
            "volatility_propagation": round(min(100.0, (_safe_float(vol_world.get("probability"), 0) or 0) * 2.4), 1),
            "momentum_spillover": round(_safe_float(cross_market.get("cross_asset_momentum"), 0) or 0, 1),
            "risk_off_cascade": round(min(100.0, (_safe_float(cascade_world.get("probability"), 0) or 0) * 2.2), 1),
            "chain_reaction_level": "high" if propagation >= 68 else "moderate" if propagation >= 42 else "low",
        }

    @staticmethod
    def _strategic_forecast_horizon(signal_payload: Dict, worlds: List[Dict], branches: Dict) -> Dict:
        dominant = worlds[0] if worlds else {}
        uncertainty = _safe_float((signal_payload.get("uncertainty_intelligence") or {}).get("score"), 35) or 35
        persistence = _safe_float((signal_payload.get("long_horizon_intelligence") or {}).get("regime_persistence"), 0) or 0
        base_confidence = _safe_float(dominant.get("confidence"), 50) or 50
        decay = max(8.0, uncertainty * 0.22)
        return {
            "short_term": {
                "bias": dominant.get("bias") or "HOLD",
                "world": dominant.get("world"),
                "confidence": round(base_confidence, 1),
            },
            "medium_term": {
                "bias": dominant.get("bias") if persistence >= 4 else "HOLD",
                "world": dominant.get("world"),
                "confidence": round(max(10.0, base_confidence - decay), 1),
            },
            "long_term": {
                "bias": "HOLD" if uncertainty >= 48 else dominant.get("bias"),
                "world": "regime_persistence" if persistence >= 8 else "transition_watch",
                "confidence": round(max(8.0, base_confidence - decay * 1.8), 1),
            },
            "forecast_confidence_decay": round(decay, 1),
            "regime_persistence_probability": round(min(100.0, persistence * 7.5 + base_confidence * 0.26), 1),
            "strategic_instability": branches.get("path_comparison") == "wide_distribution",
        }

    @staticmethod
    def _autonomous_simulation_council(signal_payload: Dict, worlds: List[Dict], counterfactuals: Dict) -> Dict:
        agents = signal_payload.get("specialized_agents") or {}
        dominant = worlds[0] if worlds else {}
        evaluations = {}
        for name, agent in agents.items():
            stance = agent.get("stance")
            supports = stance == dominant.get("bias") or (stance == "HOLD" and dominant.get("bias") == "HOLD")
            evaluations[name] = {
                "simulated_future": dominant.get("world"),
                "supports_path": supports,
                "resilience_score": round((_safe_float(agent.get("score"), 0) or 0) * (1.0 if supports else 0.72), 1),
            }
        challenges = [name for name, item in evaluations.items() if not item.get("supports_path")]
        return {
            "agent_future_evaluations": evaluations,
            "challenged_assumptions": challenges[:5],
            "competing_future_count": len(worlds),
            "council_view": "resilient" if len(challenges) <= 3 else "contested",
            "counterfactual_focus": max(counterfactuals.items(), key=lambda pair: _safe_float(pair[1].get("probability"), 0) or 0)[0] if counterfactuals else None,
        }

    @staticmethod
    def _strategic_resilience_scoring(signal_payload: Dict, worlds: List[Dict], chain_reactions: Dict) -> Dict:
        trend = _safe_float((signal_payload.get("probabilities") or {}).get("continuation"), 50) or 50
        reversal = _safe_float((signal_payload.get("probabilities") or {}).get("reversal"), 40) or 40
        uncertainty = _safe_float((signal_payload.get("uncertainty_intelligence") or {}).get("score"), 35) or 35
        chain = _safe_float(chain_reactions.get("risk_off_cascade"), 0) or 0
        robustness = max(0.0, min(100.0, trend * 0.48 + (_safe_float((signal_payload.get("strategic_consensus") or {}).get("score"), 50) or 50) * 0.32 - uncertainty * 0.22))
        fragility = max(0.0, min(100.0, reversal * 0.36 + uncertainty * 0.28 + chain * 0.22))
        sustainability = max(0.0, min(100.0, robustness - fragility * 0.32 + (_safe_float((signal_payload.get("execution_quality") or {}).get("score"), 50) or 50) * 0.18))
        return {
            "trend_robustness": round(robustness, 1),
            "market_fragility": round(fragility, 1),
            "momentum_sustainability": round(sustainability, 1),
            "reversal_vulnerability": round(min(100.0, reversal * 0.72 + fragility * 0.28), 1),
            "resilience_state": "robust" if robustness >= 68 and fragility < 48 else "fragile" if fragility >= 62 else "mixed",
        }

    @staticmethod
    def _dynamic_future_confidence_map(worlds: List[Dict], branches: Dict, forecast: Dict) -> Dict:
        unstable = [branch for branch in branches.get("branches", []) if branch.get("branch_risk", 0) >= 48]
        clusters = [world.get("world") for world in worlds if world.get("probability", 0) >= 16 and world.get("confidence", 0) < 58]
        return {
            "strongest_future_path": branches.get("best_path"),
            "unstable_branches": unstable[:4],
            "uncertainty_clusters": clusters[:5],
            "high_risk_transitions": [world.get("world") for world in worlds if world.get("world") in {"macro_reversal_world", "liquidity_contraction_world", "risk_off_cascade_world"} and world.get("probability", 0) >= 16],
            "forecast_decay": forecast.get("forecast_confidence_decay"),
        }

    def _predictive_memory_system(self, worlds: List[Dict], forecast: Dict) -> Dict:
        recent = list(self._forecast_memory)[-120:]
        if len(recent) >= 3:
            latest_regime = recent[-1].get("regime")
            for forecast_item in recent[-12:]:
                if forecast_item.get("dominant_world") and latest_regime and latest_regime not in str(forecast_item.get("dominant_world")):
                    self._simulation_errors.append({
                        "frame": forecast_item.get("frame"),
                        "forecast": forecast_item.get("dominant_world"),
                        "actual_regime": latest_regime,
                    })
                    break
        dominant = worlds[0].get("world") if worlds else None
        successes = sum(1 for item in recent if item.get("dominant_world") == dominant)
        return {
            "forecast_memory_count": len(recent),
            "dominant_world_recurrence": successes,
            "recurring_forecast_errors": list(self._simulation_errors)[-6:],
            "regime_forecasting_accuracy": round(max(0.0, 100.0 - len(self._simulation_errors) / max(1, len(recent)) * 100.0), 1) if recent else None,
            "last_forecasts": recent[-5:],
        }

    @staticmethod
    def _macro_event_anticipation(signal_payload: Dict, worlds: List[Dict]) -> Dict:
        lookup = {item.get("world"): item for item in worlds}
        return {
            "volatility_expansion_likelihood": lookup.get("high_volatility_breakout_world", {}).get("probability"),
            "liquidity_contraction_probability": lookup.get("liquidity_contraction_world", {}).get("probability"),
            "panic_transition_probability": lookup.get("risk_off_cascade_world", {}).get("probability"),
            "euphoria_transition_probability": lookup.get("slow_trend_continuation_world", {}).get("probability") if (signal_payload.get("institutional_market_state") or {}).get("state") == "euphoria" else max(0.0, (_safe_float(lookup.get("high_volatility_breakout_world", {}).get("probability"), 0) or 0) - 6.0),
        }

    @staticmethod
    def _strategic_instability_engine(signal_payload: Dict, worlds: List[Dict], chain_reactions: Dict) -> Dict:
        narrative = _safe_float((signal_payload.get("narrative_confidence") or {}).get("overall"), 50) or 50
        uncertainty = _safe_float((signal_payload.get("uncertainty_intelligence") or {}).get("score"), 35) or 35
        transition_pressure = sum(world.get("probability", 0) for world in worlds if world.get("world") in {"macro_reversal_world", "liquidity_contraction_world", "risk_off_cascade_world"})
        hidden_volatility = _safe_float(chain_reactions.get("volatility_propagation"), 0) or 0
        fragility_zones = []
        if narrative < 48:
            fragility_zones.append("unstable_narrative")
        if transition_pressure >= 42:
            fragility_zones.append("regime_transition_pressure")
        if hidden_volatility >= 55:
            fragility_zones.append("hidden_volatility_buildup")
        score = min(100.0, (100.0 - narrative) * 0.24 + uncertainty * 0.34 + transition_pressure * 0.28 + hidden_volatility * 0.14)
        return {
            "strategic_instability": round(score, 1),
            "unstable_narratives": narrative < 48,
            "regime_transition_pressure": round(transition_pressure, 1),
            "hidden_volatility_buildup": round(hidden_volatility, 1),
            "fragility_zones": fragility_zones,
            "instability_level": "high" if score >= 68 else "moderate" if score >= 44 else "low",
        }

    @staticmethod
    def _strategic_foresight_summaries(worlds: List[Dict], forecast: Dict, instability: Dict, resilience: Dict) -> Dict:
        dominant = worlds[0] if worlds else {}
        threats = []
        if instability.get("instability_level") != "low":
            threats.extend(instability.get("fragility_zones") or [])
        if resilience.get("resilience_state") == "fragile":
            threats.append("fragile_market_structure")
        high_conviction = [world for world in worlds if world.get("probability", 0) >= 24 and world.get("confidence", 0) >= 58]
        return {
            "future_market_outlook": f"{dominant.get('world', 'unknown')} is the dominant probable path",
            "dominant_probable_path": dominant,
            "emerging_strategic_threats": threats[:5],
            "high_conviction_future_scenarios": high_conviction[:3],
            "short_term_bias": forecast.get("short_term", {}).get("bias"),
            "medium_term_bias": forecast.get("medium_term", {}).get("bias"),
        }

    @staticmethod
    def _autonomous_future_adaptation(signal_payload: Dict, instability: Dict, resilience: Dict, forecast: Dict) -> Dict:
        instability_score = _safe_float(instability.get("strategic_instability"), 0) or 0
        fragile = resilience.get("resilience_state") == "fragile"
        if instability_score >= 68 or fragile:
            stance = "defensive_future_mode"
            exposure = "reduce"
            multiplier = 0.55
        elif forecast.get("short_term", {}).get("confidence", 0) >= 68 and resilience.get("resilience_state") == "robust":
            stance = "future_aligned_offense"
            exposure = "increase_selectively"
            multiplier = 1.05
        else:
            stance = "balanced_foresight"
            exposure = "maintain_selectivity"
            multiplier = 0.82
        return {
            "future_stance": stance,
            "exposure_adjustment": exposure,
            "aggressiveness_multiplier": multiplier,
            "defensive_strategy_elevation": stance == "defensive_future_mode",
            "reason": f"{instability.get('instability_level')} instability with {resilience.get('resilience_state')} resilience",
        }

    def _self_evolving_intelligence_engine(self, vision: Dict, screen_text: Dict, signal_payload: Dict, indicators: Dict) -> Dict:
        meta_reasoning = self._meta_cognitive_reasoning(signal_payload)
        agent_evolution = self._self_evolving_agent_architecture(signal_payload, meta_reasoning)
        architecture = self._autonomous_architecture_adaptation(signal_payload, meta_reasoning, agent_evolution)
        emergent = self._emergent_behavior_detection(signal_payload, meta_reasoning)
        optimization = self._recursive_strategic_optimization(signal_payload, meta_reasoning, emergent)
        reflection = self._self_reflection_engine_v2(signal_payload, meta_reasoning, architecture)
        experiments = self._autonomous_reasoning_experiments(signal_payload, meta_reasoning)
        topology = self._adaptive_cognitive_topology(signal_payload, architecture, experiments)
        tracking = self._strategic_intelligence_evolution_tracking()
        resilience = self._autonomous_cognitive_resilience(signal_payload, meta_reasoning, tracking)
        synthesis = self._emergent_strategic_synthesis(signal_payload, emergent, topology)
        long_horizon = self._long_horizon_cognitive_adaptation(signal_payload)
        governance = self._intelligence_governance_layer(signal_payload, resilience, optimization, architecture)
        diagnostics = self._self_evolution_diagnostics_overlay(meta_reasoning, architecture, emergent, resilience, tracking, governance)

        self._evolution_memory.append({
            "timestamp": _utc_now(),
            "frame": self.frame_count,
            "symbol": screen_text.get("symbol") or vision.get("detected_symbol"),
            "evolution_state": diagnostics.get("cognitive_evolution_state"),
            "architecture": architecture.get("adaptation_state"),
            "quality": meta_reasoning.get("reasoning_quality"),
            "stability": resilience.get("cognitive_stability"),
            "governance": governance.get("governance_state"),
            "dominant_pathway": meta_reasoning.get("strongest_cognitive_chain"),
        })

        return {
            "meta_cognitive_reasoning": meta_reasoning,
            "self_evolving_agents": agent_evolution,
            "architecture_adaptation": architecture,
            "emergent_behavior": emergent,
            "recursive_optimization": optimization,
            "self_reflection_v2": reflection,
            "reasoning_experiments": experiments,
            "cognitive_topology": topology,
            "intelligence_evolution_tracking": tracking,
            "cognitive_resilience": resilience,
            "emergent_synthesis": synthesis,
            "long_horizon_cognitive_adaptation": long_horizon,
            "intelligence_governance": governance,
            "self_evolution_diagnostics": diagnostics,
        }

    @staticmethod
    def _meta_cognitive_reasoning(signal_payload: Dict) -> Dict:
        consensus = _safe_float((signal_payload.get("internal_consensus") or {}).get("consensus_score"), 0) or 0
        strategic = _safe_float((signal_payload.get("strategic_consensus") or {}).get("score"), 0) or 0
        forecast = _safe_float((signal_payload.get("strategic_forecast") or {}).get("short_term", {}).get("confidence"), 0) or 0
        execution = _safe_float((signal_payload.get("execution_quality") or {}).get("score"), 0) or 0
        uncertainty = _safe_float((signal_payload.get("uncertainty_intelligence") or {}).get("score"), 50) or 50
        instability = _safe_float((signal_payload.get("strategic_instability") or {}).get("strategic_instability"), 35) or 35
        pathways = {
            "perception_to_signal": _safe_float(signal_payload.get("reliability"), 0) or 0,
            "signal_to_consensus": consensus,
            "consensus_to_execution": execution,
            "execution_to_foresight": forecast,
            "foresight_to_governance": max(0.0, 100.0 - instability),
        }
        strongest = max(pathways, key=pathways.get)
        weakest = min(pathways, key=pathways.get)
        quality = max(0.0, min(100.0, consensus * 0.24 + strategic * 0.24 + execution * 0.18 + forecast * 0.18 - uncertainty * 0.14 - instability * 0.10))
        return {
            "reasoning_quality": round(quality, 1),
            "reasoning_pathways": {key: round(value, 1) for key, value in pathways.items()},
            "strongest_cognitive_chain": strongest,
            "weakest_cognitive_chain": weakest,
            "success_drivers": [key for key, value in pathways.items() if value >= 62],
            "failure_drivers": [key for key, value in pathways.items() if value < 45],
            "why_reasoning_succeeds": "High pathway agreement with manageable uncertainty" if quality >= 65 else "Reasoning is still forming or contested",
        }

    def _self_evolving_agent_architecture(self, signal_payload: Dict, meta: Dict) -> Dict:
        agents = signal_payload.get("specialized_agents") or {}
        tracking = self._agent_performance_weights()
        evolved = {}
        for name, agent in agents.items():
            base = _safe_float(agent.get("confidence"), 50) or 50
            specialization = "growing" if base >= 64 and name in tracking else "stable" if base >= 45 else "weakening"
            evolved[name] = {
                "specialization": specialization,
                "influence_multiplier": round(tracking.get(name, 1.0) * (1.08 if specialization == "growing" else 0.86 if specialization == "weakening" else 1.0), 2),
                "reasoning_layer": agent.get("layer"),
                "should_suppress": specialization == "weakening" and meta.get("reasoning_quality", 0) < 55,
            }
        return {
            "agents": evolved,
            "architecture_mode": "evolving" if meta.get("reasoning_quality", 0) >= 58 else "stabilizing",
            "specialization_growth_count": sum(1 for item in evolved.values() if item.get("specialization") == "growing"),
            "suppressed_agent_count": sum(1 for item in evolved.values() if item.get("should_suppress")),
        }

    @staticmethod
    def _autonomous_architecture_adaptation(signal_payload: Dict, meta: Dict, agent_evolution: Dict) -> Dict:
        uncertainty = (signal_payload.get("uncertainty_intelligence") or {}).get("level")
        future_stance = (signal_payload.get("future_adaptation") or {}).get("future_stance")
        weak_paths = meta.get("failure_drivers") or []
        strengthened = meta.get("success_drivers") or []
        if uncertainty == "high" or future_stance == "defensive_future_mode":
            state = "defensive_reorganization"
            route = "risk_governed"
        elif agent_evolution.get("specialization_growth_count", 0) >= 3:
            state = "specialist_expansion"
            route = "agent_weighted"
        elif weak_paths:
            state = "bottleneck_repair"
            route = "pathway_rebalance"
        else:
            state = "steady_evolution"
            route = "balanced"
        return {
            "adaptation_state": state,
            "routing_mode": route,
            "suppressed_cognitive_paths": weak_paths[:4],
            "strengthened_cognitive_structures": strengthened[:4],
            "pipeline_rebalance": "increase_risk_and_foresight" if state == "defensive_reorganization" else "increase_successful_specialists" if state == "specialist_expansion" else "balanced",
        }

    def _emergent_behavior_detection(self, signal_payload: Dict, meta: Dict) -> Dict:
        recent = list(self._evolution_memory)[-120:]
        patterns: Dict[str, int] = {}
        for item in recent:
            key = str(item.get("dominant_pathway") or "unknown")
            patterns[key] = patterns.get(key, 0) + 1
        dominant_pattern = max(patterns, key=patterns.get) if patterns else meta.get("strongest_cognitive_chain")
        unexpected_success = meta.get("reasoning_quality", 0) >= 70 and (signal_payload.get("quality_tier") or {}).get("tier") not in {"S Tier", "A Tier"}
        hidden = []
        if unexpected_success:
            hidden.append("lower_tier_high_reasoning_quality")
        if patterns.get(dominant_pattern, 0) >= 6:
            hidden.append(f"recurring_{dominant_pattern}")
        return {
            "unexpected_successful_strategies": ["cognitive_override"] if unexpected_success else [],
            "recurring_emergent_behaviors": [dominant_pattern] if dominant_pattern else [],
            "evolving_strategic_patterns": hidden,
            "hidden_intelligence_structures": hidden[:4],
            "emergence_score": round(min(100.0, meta.get("reasoning_quality", 0) * 0.48 + len(hidden) * 18.0), 1),
        }

    @staticmethod
    def _recursive_strategic_optimization(signal_payload: Dict, meta: Dict, emergent: Dict) -> Dict:
        uncertainty = _safe_float((signal_payload.get("uncertainty_intelligence") or {}).get("score"), 50) or 50
        forecast_errors = len((signal_payload.get("predictive_memory") or {}).get("recurring_forecast_errors") or [])
        optimization = {
            "forecasting_logic": "tighten_branch_thresholds" if forecast_errors >= 3 else "maintain",
            "consensus_weighting": "favor_strongest_chain" if meta.get("strongest_cognitive_chain") else "balanced",
            "uncertainty_handling": "increase_hold_bias" if uncertainty >= 58 else "normal",
            "simulation_branching": "prune_low_confidence" if forecast_errors >= 2 else "expand_counterfactuals" if emergent.get("emergence_score", 0) >= 60 else "normal",
            "trade_lifecycle_intelligence": "tighten_exit_logic" if (signal_payload.get("strategic_resilience") or {}).get("resilience_state") == "fragile" else "normal",
        }
        return {
            "optimizations": optimization,
            "optimization_pressure": round(min(100.0, uncertainty * 0.36 + forecast_errors * 12.0 + len(emergent.get("hidden_intelligence_structures") or []) * 10.0), 1),
            "recursive_improvement_state": "active" if uncertainty >= 50 or forecast_errors else "watching",
        }

    def _self_reflection_engine_v2(self, signal_payload: Dict, meta: Dict, architecture: Dict) -> Dict:
        recent = list(self._evolution_memory)[-160:]
        avg_quality = sum(_safe_float(item.get("quality"), 0) or 0 for item in recent) / max(1, len(recent))
        drift_items = [item for item in recent if item.get("stability") in {"unstable", "fragile"}]
        bottlenecks = meta.get("failure_drivers") or []
        efficiency = max(0.0, min(100.0, meta.get("reasoning_quality", 0) * 0.54 + avg_quality * 0.32 - len(bottlenecks) * 5.0))
        return {
            "long_term_cognitive_performance": round(avg_quality, 1) if recent else None,
            "strategic_evolution_quality": round(meta.get("reasoning_quality", 0), 1),
            "model_drift_patterns": "elevated" if len(drift_items) >= 5 else "normal",
            "architecture_efficiency": round(efficiency, 1),
            "intelligence_bottlenecks": bottlenecks,
            "reflection_summary": f"{architecture.get('adaptation_state')} with {len(bottlenecks)} bottlenecks",
        }

    def _autonomous_reasoning_experiments(self, signal_payload: Dict, meta: Dict) -> Dict:
        baseline = _safe_float(meta.get("reasoning_quality"), 0) or 0
        experiments = [
            {"name": "risk_first_topology", "score": baseline + (8 if (signal_payload.get("future_adaptation") or {}).get("future_stance") == "defensive_future_mode" else -2)},
            {"name": "execution_first_topology", "score": baseline + ((_safe_float((signal_payload.get("execution_quality") or {}).get("score"), 0) or 0) - 55) * 0.12},
            {"name": "foresight_first_topology", "score": baseline + ((_safe_float((signal_payload.get("strategic_forecast") or {}).get("short_term", {}).get("confidence"), 0) or 0) - 55) * 0.14},
            {"name": "agent_consensus_topology", "score": baseline + ((_safe_float((signal_payload.get("internal_consensus") or {}).get("consensus_score"), 0) or 0) - 55) * 0.15},
        ]
        ranked = sorted([{**item, "score": round(max(0.0, min(100.0, item["score"])), 1)} for item in experiments], key=lambda item: item["score"], reverse=True)
        winner = ranked[0]
        self._reasoning_experiments.append({"frame": self.frame_count, "winner": winner.get("name"), "score": winner.get("score")})
        return {
            "active_experiments": ranked,
            "winning_experiment": winner,
            "competing_intelligence_models": [item.get("name") for item in ranked],
            "experiment_history": list(self._reasoning_experiments)[-8:],
        }

    @staticmethod
    def _adaptive_cognitive_topology(signal_payload: Dict, architecture: Dict, experiments: Dict) -> Dict:
        winner = (experiments.get("winning_experiment") or {}).get("name")
        temp_agents = []
        if architecture.get("adaptation_state") == "defensive_reorganization":
            temp_agents.append("Fragility Specialist")
        if winner == "foresight_first_topology":
            temp_agents.append("Forecast Arbiter")
        redundant_paths = []
        if "perception_to_signal" in (architecture.get("suppressed_cognitive_paths") or []) and signal_payload.get("chartAreaConfidence", 1) < 0.5:
            redundant_paths.append("low_confidence_perception_route")
        return {
            "topology_state": winner or "balanced",
            "temporary_specialist_agents": temp_agents,
            "merged_redundant_paths": redundant_paths,
            "contextual_routing": architecture.get("routing_mode"),
            "reshaped_layers": architecture.get("pipeline_rebalance"),
        }

    def _strategic_intelligence_evolution_tracking(self) -> Dict:
        recent = list(self._evolution_memory)[-180:]
        if not recent:
            return {
                "cognitive_improvement_rate": None,
                "evolving_strategic_quality": None,
                "agent_specialization_growth": 0,
                "adaptation_success_rate": None,
            }
        split = max(1, len(recent) // 2)
        older = recent[:split]
        newer = recent[split:]
        old_quality = sum(_safe_float(item.get("quality"), 0) or 0 for item in older) / max(1, len(older))
        new_quality = sum(_safe_float(item.get("quality"), 0) or 0 for item in newer) / max(1, len(newer))
        stable = sum(1 for item in newer if item.get("stability") in {"stable", "resilient"})
        return {
            "cognitive_improvement_rate": round(new_quality - old_quality, 1),
            "evolving_strategic_quality": round(new_quality, 1),
            "agent_specialization_growth": sum(1 for item in newer if item.get("architecture") == "specialist_expansion"),
            "adaptation_success_rate": round(stable / max(1, len(newer)) * 100.0, 1),
        }

    @staticmethod
    def _autonomous_cognitive_resilience(signal_payload: Dict, meta: Dict, tracking: Dict) -> Dict:
        uncertainty = _safe_float((signal_payload.get("uncertainty_intelligence") or {}).get("score"), 50) or 50
        instability = _safe_float((signal_payload.get("strategic_instability") or {}).get("strategic_instability"), 35) or 35
        confidence = _safe_float(signal_payload.get("confidence"), 50) or 50
        quality = _safe_float(meta.get("reasoning_quality"), 0) or 0
        overfit = confidence >= 82 and quality < 58
        feedback_collapse = uncertainty >= 72 and instability >= 68
        hallucination = confidence >= 78 and (signal_payload.get("cognitive_conflicts") or {}).get("conflict_count", 0) >= 3
        score = max(0.0, min(100.0, quality * 0.54 + max(0.0, 100.0 - uncertainty) * 0.24 + (_safe_float(tracking.get("adaptation_success_rate"), 50) or 50) * 0.22))
        if feedback_collapse or hallucination:
            state = "unstable"
        elif overfit or score < 45:
            state = "fragile"
        else:
            state = "resilient" if score >= 68 else "stable"
        return {
            "cognitive_stability": state,
            "resilience_score": round(score, 1),
            "overfitting_risk": overfit,
            "feedback_loop_collapse_risk": feedback_collapse,
            "strategic_hallucination_risk": hallucination,
            "instability_flags": [flag for flag, active in {
                "overfitting": overfit,
                "feedback_loop_collapse": feedback_collapse,
                "strategic_hallucination": hallucination,
            }.items() if active],
        }

    @staticmethod
    def _emergent_strategic_synthesis(signal_payload: Dict, emergent: Dict, topology: Dict) -> Dict:
        combos = []
        if "Forecast Arbiter" in topology.get("temporary_specialist_agents", []):
            combos.append("foresight_weighted_execution")
        if "Fragility Specialist" in topology.get("temporary_specialist_agents", []):
            combos.append("defensive_fragility_filter")
        if emergent.get("emergence_score", 0) >= 55:
            combos.append("emergent_pathway_amplification")
        return {
            "novel_strategic_combinations": combos,
            "hidden_market_relationships": emergent.get("hidden_intelligence_structures") or [],
            "higher_order_reasoning_structures": [topology.get("topology_state")] if topology.get("topology_state") else [],
            "synthesis_confidence": round(min(100.0, emergent.get("emergence_score", 0) * 0.52 + len(combos) * 14.0), 1),
        }

    @staticmethod
    def _long_horizon_cognitive_adaptation(signal_payload: Dict) -> Dict:
        market_state = (signal_payload.get("institutional_market_state") or {}).get("state")
        liquidity = (signal_payload.get("cross_market_intelligence") or {}).get("liquidity_shift")
        volatility = _safe_float(signal_payload.get("volatility_score"), 40) or 40
        if market_state in {"euphoria", "expansion"}:
            adaptation = "bull_market_growth_topology"
        elif market_state in {"panic", "distribution"}:
            adaptation = "bear_market_defensive_topology"
        elif volatility >= 68:
            adaptation = "high_volatility_resilience_topology"
        elif liquidity == "deteriorating":
            adaptation = "low_liquidity_protection_topology"
        else:
            adaptation = "balanced_long_horizon_topology"
        return {
            "active_long_horizon_topology": adaptation,
            "bull_market_evolution": adaptation == "bull_market_growth_topology",
            "bear_market_evolution": adaptation == "bear_market_defensive_topology",
            "high_volatility_evolution": adaptation == "high_volatility_resilience_topology",
            "low_liquidity_evolution": adaptation == "low_liquidity_protection_topology",
        }

    @staticmethod
    def _intelligence_governance_layer(signal_payload: Dict, resilience: Dict, optimization: Dict, architecture: Dict) -> Dict:
        flags = list(resilience.get("instability_flags") or [])
        pressure = _safe_float(optimization.get("optimization_pressure"), 0) or 0
        if pressure >= 78:
            flags.append("excessive_recursive_pressure")
        if architecture.get("adaptation_state") == "specialist_expansion" and (signal_payload.get("uncertainty_intelligence") or {}).get("level") == "high":
            flags.append("unstable_specialist_expansion")
        confidence = _safe_float(signal_payload.get("confidence"), 50) or 50
        if confidence >= 86 and resilience.get("cognitive_stability") in {"fragile", "unstable"}:
            flags.append("excessive_confidence_escalation")
        governed = bool(flags)
        return {
            "governance_state": "restricted" if governed else "clear",
            "safeguards_active": flags,
            "runaway_feedback_guard": "active" if "feedback_loop_collapse" in flags else "watching",
            "confidence_ceiling": 68 if governed else 92,
            "evolution_allowed": not governed,
            "governance_reason": "; ".join(flags) if flags else "Evolution is inside stability limits",
        }

    @staticmethod
    def _self_evolution_diagnostics_overlay(meta: Dict, architecture: Dict, emergent: Dict, resilience: Dict, tracking: Dict, governance: Dict) -> Dict:
        if governance.get("governance_state") == "restricted":
            state = "governed"
        elif resilience.get("cognitive_stability") == "resilient" and meta.get("reasoning_quality", 0) >= 66:
            state = "self_improving"
        elif architecture.get("adaptation_state") in {"bottleneck_repair", "defensive_reorganization"}:
            state = "repairing"
        else:
            state = "evolving"
        confidence = max(0.0, min(100.0, meta.get("reasoning_quality", 0) * 0.42 + resilience.get("resilience_score", 0) * 0.34 + (_safe_float(tracking.get("adaptation_success_rate"), 50) or 50) * 0.24))
        return {
            "cognitive_evolution_state": state,
            "architecture_adaptation": architecture.get("adaptation_state"),
            "dominant_reasoning_pathway": meta.get("strongest_cognitive_chain"),
            "emergent_strategy_detected": bool(emergent.get("hidden_intelligence_structures")),
            "cognitive_stability": resilience.get("cognitive_stability"),
            "evolution_confidence": round(confidence, 1),
            "governance_state": governance.get("governance_state"),
        }

    def _collective_intelligence_ecosystem(self, vision: Dict, screen_text: Dict, signal_payload: Dict, indicators: Dict) -> Dict:
        node = self._distributed_node_snapshot(vision, screen_text, signal_payload)
        self._ecosystem_memory.append(node)
        architecture = self._distributed_intelligence_architecture(node)
        shared_memory = self._collective_strategic_memory()
        federated = self._federated_learning_layer(node, shared_memory)
        adaptation = self._ecosystem_wide_adaptation(shared_memory, federated)
        collaboration = self._distributed_agent_collaboration(signal_payload, node, shared_memory)
        uncertainty = self._collective_uncertainty_intelligence(shared_memory, node)
        simulation = self._collaborative_simulation_intelligence(signal_payload, shared_memory)
        reputation = self._intelligence_reputation_system(shared_memory, signal_payload)
        governance = self._distributed_governance_safeguards(uncertainty, reputation, adaptation)
        analytics = self._strategic_ecosystem_analytics(shared_memory, federated, reputation)
        propagation = self._autonomous_discovery_propagation(shared_memory, reputation, governance)
        topology = self._federated_cognitive_topology(signal_payload, propagation, analytics)
        market_layer = self._collective_market_intelligence_layer(shared_memory, simulation, uncertainty)
        resilience = self._distributed_resilience_engine(shared_memory, governance, reputation)
        diagnostics = self._collective_intelligence_overlay_diagnostics(market_layer, uncertainty, federated, analytics, resilience)

        if propagation.get("propagate"):
            self._federated_updates.append({
                "timestamp": _utc_now(),
                "frame": self.frame_count,
                "discovery": propagation.get("discovery"),
                "confidence": propagation.get("propagation_confidence"),
            })

        return {
            "distributed_intelligence": architecture,
            "collective_strategic_memory": shared_memory,
            "federated_learning": federated,
            "ecosystem_adaptation": adaptation,
            "distributed_agent_collaboration": collaboration,
            "collective_uncertainty": uncertainty,
            "collaborative_simulation": simulation,
            "intelligence_reputation": reputation,
            "distributed_governance": governance,
            "ecosystem_analytics": analytics,
            "discovery_propagation": propagation,
            "federated_topology": topology,
            "collective_market_intelligence": market_layer,
            "distributed_resilience": resilience,
            "collective_diagnostics": diagnostics,
        }

    def _distributed_node_snapshot(self, vision: Dict, screen_text: Dict, signal_payload: Dict) -> Dict:
        symbol = screen_text.get("symbol") or vision.get("detected_symbol")
        return {
            "node_id": os.getenv("NEUROTRADE_NODE_ID", "local-node"),
            "timestamp": _utc_now(),
            "frame": self.frame_count,
            "symbol": symbol,
            "market_group": self._correlation_group(symbol),
            "strategy": self.strategy_mode,
            "signal": signal_payload.get("signal") or "HOLD",
            "quality": _safe_float((signal_payload.get("quality_tier") or {}).get("score"), 0) or 0,
            "reasoning_path": (signal_payload.get("self_evolution_diagnostics") or {}).get("dominant_reasoning_pathway"),
            "evolution_state": (signal_payload.get("self_evolution_diagnostics") or {}).get("cognitive_evolution_state"),
            "stability": (signal_payload.get("cognitive_resilience") or {}).get("cognitive_stability"),
            "forecast_world": (signal_payload.get("future_state_simulation") or {}).get("dominant_path", {}).get("world"),
            "forecast_confidence": _safe_float((signal_payload.get("strategic_forecast") or {}).get("short_term", {}).get("confidence"), 0) or 0,
            "uncertainty": _safe_float((signal_payload.get("uncertainty_intelligence") or {}).get("score"), 0) or 0,
            "market_state": (signal_payload.get("institutional_market_state") or {}).get("state"),
            "emergent": bool((signal_payload.get("self_evolution_diagnostics") or {}).get("emergent_strategy_detected")),
            "governance": (signal_payload.get("intelligence_governance") or {}).get("governance_state"),
        }

    def _distributed_intelligence_architecture(self, node: Dict) -> Dict:
        recent = list(self._ecosystem_memory)[-80:]
        nodes = sorted({item.get("node_id") for item in recent if item.get("node_id")})
        groups = sorted({item.get("market_group") for item in recent if item.get("market_group")})
        discoveries = [item for item in recent if item.get("emergent")]
        return {
            "node_id": node.get("node_id"),
            "connected_nodes": len(nodes) or 1,
            "observed_nodes": nodes or [node.get("node_id")],
            "observed_market_groups": groups,
            "shared_intelligence_enabled": True,
            "strategic_insight_exchange": len(discoveries),
            "sync_mode": "local_federated_ready",
        }

    def _collective_strategic_memory(self) -> Dict:
        recent = list(self._ecosystem_memory)[-240:]
        successful = [item for item in recent if (_safe_float(item.get("quality"), 0) or 0) >= 68 and item.get("stability") in {"stable", "resilient"}]
        failed = [item for item in recent if item.get("stability") in {"fragile", "unstable"} or (_safe_float(item.get("quality"), 0) or 0) < 42]
        structures: Dict[str, int] = {}
        patterns: Dict[str, int] = {}
        high_paths: Dict[str, int] = {}
        for item in recent:
            if item.get("market_state"):
                structures[item["market_state"]] = structures.get(item["market_state"], 0) + 1
            if item.get("forecast_world"):
                patterns[item["forecast_world"]] = patterns.get(item["forecast_world"], 0) + 1
            if item.get("reasoning_path") and item in successful:
                high_paths[item["reasoning_path"]] = high_paths.get(item["reasoning_path"], 0) + 1
        return {
            "successful_strategies": self._top_counts([item.get("strategy") for item in successful]),
            "failed_regimes": self._top_counts([item.get("market_state") for item in failed]),
            "recurring_market_structures": self._top_counts(list(structures.elements()) if hasattr(structures, "elements") else [key for key, count in structures.items() for _ in range(count)]),
            "emergent_patterns": self._top_counts([item.get("forecast_world") for item in recent if item.get("emergent")]),
            "instability_environments": self._top_counts([item.get("market_group") for item in failed]),
            "high_performing_reasoning_paths": self._top_counts([key for key, count in high_paths.items() for _ in range(count)]),
            "memory_size": len(recent),
        }

    @staticmethod
    def _top_counts(values: List[Optional[str]], limit: int = 5) -> List[Dict]:
        counts: Dict[str, int] = {}
        for value in values:
            if not value:
                continue
            text = str(value)
            counts[text] = counts.get(text, 0) + 1
        return [{"name": key, "count": count} for key, count in sorted(counts.items(), key=lambda pair: pair[1], reverse=True)[:limit]]

    def _federated_learning_layer(self, node: Dict, memory: Dict) -> Dict:
        recent = list(self._ecosystem_memory)[-160:]
        avg_quality = sum(_safe_float(item.get("quality"), 0) or 0 for item in recent) / max(1, len(recent))
        avg_uncertainty = sum(_safe_float(item.get("uncertainty"), 0) or 0 for item in recent) / max(1, len(recent))
        diversity = len({item.get("market_group") for item in recent if item.get("market_group")})
        update = {
            "frame": self.frame_count,
            "node_id": node.get("node_id"),
            "quality": round(avg_quality, 1),
            "uncertainty": round(avg_uncertainty, 1),
            "diversity": diversity,
        }
        self._federated_updates.append(update)
        return {
            "state": "aggregating" if len(recent) >= 8 else "warming_up",
            "safe_aggregation": True,
            "global_quality_estimate": round(avg_quality, 1),
            "global_uncertainty_estimate": round(avg_uncertainty, 1),
            "environment_diversity": diversity,
            "overfitting_guard": "active" if diversity < 2 and len(recent) >= 12 else "watching",
            "recent_updates": list(self._federated_updates)[-6:],
        }

    @staticmethod
    def _ecosystem_wide_adaptation(memory: Dict, federated: Dict) -> Dict:
        improving = [item for item in memory.get("successful_strategies") or [] if item.get("count", 0) >= 2]
        degrading = [item for item in memory.get("failed_regimes") or [] if item.get("count", 0) >= 2]
        uncertainty = _safe_float(federated.get("global_uncertainty_estimate"), 0) or 0
        return {
            "globally_improving_strategies": improving,
            "degrading_environments": degrading,
            "collective_reasoning_rebalance": "defensive" if uncertainty >= 58 else "growth" if improving else "balanced",
            "network_adaptation": "reduce_aggressiveness" if uncertainty >= 58 or degrading else "selective_expansion",
        }

    @staticmethod
    def _distributed_agent_collaboration(signal_payload: Dict, node: Dict, memory: Dict) -> Dict:
        agents = signal_payload.get("specialized_agents") or {}
        discoveries = memory.get("high_performing_reasoning_paths") or []
        forecast_world = node.get("forecast_world")
        challenges = []
        if (signal_payload.get("narrative_confidence") or {}).get("overall", 100) < 50:
            challenges.append("weak_narrative_challenged")
        if node.get("uncertainty", 0) >= 60:
            challenges.append("uncertainty_validation_required")
        return {
            "agent_discoveries_shared": discoveries,
            "forecast_comparison": forecast_world,
            "strategy_validation": "validated" if node.get("quality", 0) >= 62 else "needs_more_nodes",
            "weak_narrative_challenges": challenges,
            "coordinating_agents": list(agents.keys())[:8],
        }

    def _collective_uncertainty_intelligence(self, memory: Dict, node: Dict) -> Dict:
        recent = list(self._ecosystem_memory)[-120:]
        avg_uncertainty = sum(_safe_float(item.get("uncertainty"), 0) or 0 for item in recent) / max(1, len(recent))
        conflicting = len({item.get("signal") for item in recent[-20:] if item.get("signal")})
        unstable_narratives = sum(1 for item in recent[-40:] if item.get("stability") in {"fragile", "unstable"})
        systemic = min(100.0, avg_uncertainty * 0.52 + conflicting * 8.0 + unstable_narratives * 2.4)
        return {
            "global_uncertainty": round(avg_uncertainty, 1),
            "conflicting_strategic_behavior": conflicting,
            "unstable_market_narratives": unstable_narratives,
            "systemic_fragility": round(systemic, 1),
            "ecosystem_aggressiveness": "reduced" if systemic >= 58 else "normal",
            "uncertainty_state": "elevated" if systemic >= 58 else "contained",
        }

    @staticmethod
    def _collaborative_simulation_intelligence(signal_payload: Dict, memory: Dict) -> Dict:
        local_world = (signal_payload.get("future_state_simulation") or {}).get("dominant_path", {})
        shared_worlds = memory.get("emergent_patterns") or []
        top_shared = shared_worlds[0].get("name") if shared_worlds else local_world.get("world")
        local_match = top_shared == local_world.get("world")
        return {
            "distributed_future_simulations": shared_worlds,
            "ecosystem_consensus_forecast": top_shared,
            "shared_scenario_evaluation": "aligned" if local_match else "divergent",
            "collective_strategic_foresight": local_world.get("description") or "Collective foresight forming",
            "forecast_alignment": local_match,
        }

    @staticmethod
    def _intelligence_reputation_system(memory: Dict, signal_payload: Dict) -> Dict:
        agents = signal_payload.get("specialized_agents") or {}
        high_paths = {item.get("name"): item.get("count", 0) for item in memory.get("high_performing_reasoning_paths") or []}
        reputations = {}
        for name, agent in agents.items():
            path = agent.get("layer")
            score = (_safe_float(agent.get("confidence"), 50) or 50) * 0.46 + high_paths.get(path, 0) * 8.0 + (_safe_float(agent.get("score"), 50) or 50) * 0.28
            reputations[name] = round(max(0.0, min(100.0, score)), 1)
        strategy_reliability = {item.get("name"): min(100.0, item.get("count", 0) * 18.0) for item in memory.get("successful_strategies") or []}
        forecast_consistency = len(memory.get("emergent_patterns") or []) <= 2
        return {
            "agent_reputation": reputations,
            "strategy_reliability": strategy_reliability,
            "forecast_consistency": "stable" if forecast_consistency else "divergent",
            "long_term_adaptation_quality": (signal_payload.get("intelligence_evolution_tracking") or {}).get("adaptation_success_rate"),
            "highest_reputation_agent": max(reputations, key=reputations.get) if reputations else None,
        }

    @staticmethod
    def _distributed_governance_safeguards(uncertainty: Dict, reputation: Dict, adaptation: Dict) -> Dict:
        flags = []
        if uncertainty.get("systemic_fragility", 0) >= 68:
            flags.append("systemic_fragility")
        if reputation.get("forecast_consistency") == "divergent" and uncertainty.get("global_uncertainty", 0) >= 55:
            flags.append("synchronized_hallucination_risk")
        if adaptation.get("collective_reasoning_rebalance") == "growth" and uncertainty.get("systemic_fragility", 0) >= 50:
            flags.append("ecosystem_overconfidence")
        restricted = bool(flags)
        return {
            "state": "restricted" if restricted else "clear",
            "safeguards": flags,
            "runaway_collective_feedback_guard": "active" if "ecosystem_overconfidence" in flags else "watching",
            "collective_confidence_ceiling": 66 if restricted else 90,
            "shared_evolution_allowed": not restricted,
        }

    def _strategic_ecosystem_analytics(self, memory: Dict, federated: Dict, reputation: Dict) -> Dict:
        recent = list(self._ecosystem_memory)[-180:]
        if not recent:
            return {"collective_learning_evolution": None, "ecosystem_adaptation_speed": 0, "distributed_intelligence_quality": None, "strategic_convergence": "forming"}
        half = max(1, len(recent) // 2)
        old_q = sum(_safe_float(item.get("quality"), 0) or 0 for item in recent[:half]) / max(1, half)
        new_q = sum(_safe_float(item.get("quality"), 0) or 0 for item in recent[half:]) / max(1, len(recent[half:]))
        worlds = {item.get("forecast_world") for item in recent[-30:] if item.get("forecast_world")}
        return {
            "collective_learning_evolution": round(new_q - old_q, 1),
            "ecosystem_adaptation_speed": len(self._federated_updates),
            "distributed_intelligence_quality": federated.get("global_quality_estimate"),
            "strategic_convergence": "converged" if len(worlds) <= 2 else "divergent",
            "reputation_leader": reputation.get("highest_reputation_agent"),
        }

    @staticmethod
    def _autonomous_discovery_propagation(memory: Dict, reputation: Dict, governance: Dict) -> Dict:
        discovery = None
        candidates = memory.get("high_performing_reasoning_paths") or memory.get("successful_strategies") or []
        if candidates:
            discovery = candidates[0].get("name")
        confidence = 0.0
        if discovery:
            confidence = min(100.0, candidates[0].get("count", 0) * 18.0 + (0 if governance.get("state") == "restricted" else 32.0))
        return {
            "propagate": bool(discovery and confidence >= 45 and governance.get("state") != "restricted"),
            "discovery": discovery,
            "propagation_confidence": round(confidence, 1),
            "propagation_mode": "safe_gossip" if discovery else "none",
            "quarantine_required": governance.get("state") == "restricted",
        }

    @staticmethod
    def _federated_cognitive_topology(signal_payload: Dict, propagation: Dict, analytics: Dict) -> Dict:
        local_topology = (signal_payload.get("cognitive_topology") or {}).get("topology_state")
        if propagation.get("propagate"):
            shared = f"shared_{propagation.get('discovery')}"
        elif analytics.get("strategic_convergence") == "divergent":
            shared = "diversity_preserving_topology"
        else:
            shared = local_topology or "balanced_federated_topology"
        return {
            "shared_cognitive_restructuring": shared,
            "distributed_topology_optimization": analytics.get("strategic_convergence"),
            "collaborative_reasoning_evolution": "active" if propagation.get("propagate") else "observing",
            "local_topology": local_topology,
        }

    @staticmethod
    def _collective_market_intelligence_layer(memory: Dict, simulation: Dict, uncertainty: Dict) -> Dict:
        narrative = f"Ecosystem consensus favors {simulation.get('ecosystem_consensus_forecast') or 'forming'} with {uncertainty.get('uncertainty_state')} uncertainty"
        return {
            "ecosystem_strategic_narrative": narrative,
            "collective_future_outlook": simulation.get("ecosystem_consensus_forecast"),
            "distributed_market_forecast": simulation.get("shared_scenario_evaluation"),
            "global_cognitive_consensus": "strong" if simulation.get("forecast_alignment") and uncertainty.get("uncertainty_state") == "contained" else "mixed",
            "shared_memory_basis": memory.get("memory_size"),
        }

    @staticmethod
    def _distributed_resilience_engine(memory: Dict, governance: Dict, reputation: Dict) -> Dict:
        low_rep = [name for name, score in (reputation.get("agent_reputation") or {}).items() if score < 38]
        degraded_paths = [item.get("name") for item in memory.get("failed_regimes") or []]
        diversity = len(memory.get("recurring_market_structures") or [])
        collapse_risk = governance.get("state") == "restricted" and diversity <= 1
        return {
            "isolated_unstable_nodes": low_rep[:5],
            "suppressed_degraded_paths": degraded_paths[:5],
            "cognitive_diversity": diversity,
            "systemic_collapse_risk": collapse_risk,
            "resilience_state": "isolating" if low_rep or collapse_risk else "healthy",
        }

    @staticmethod
    def _collective_intelligence_overlay_diagnostics(market_layer: Dict, uncertainty: Dict, federated: Dict, analytics: Dict, resilience: Dict) -> Dict:
        stability = "stable" if resilience.get("resilience_state") == "healthy" and uncertainty.get("uncertainty_state") == "contained" else "guarded"
        confidence = max(0.0, min(100.0, (_safe_float(federated.get("global_quality_estimate"), 50) or 50) * 0.42 + max(0.0, 100.0 - (_safe_float(uncertainty.get("systemic_fragility"), 0) or 0)) * 0.32 + (_safe_float(analytics.get("distributed_intelligence_quality"), 50) or 50) * 0.26))
        return {
            "ecosystem_consensus": market_layer.get("global_cognitive_consensus"),
            "distributed_uncertainty": uncertainty.get("uncertainty_state"),
            "federated_learning_state": federated.get("state"),
            "collective_adaptation_quality": analytics.get("distributed_intelligence_quality"),
            "shared_strategic_confidence": round(confidence, 1),
            "global_cognitive_stability": stability,
        }

    def _strategic_civilization_layer(self, vision: Dict, screen_text: Dict, signal_payload: Dict, indicators: Dict) -> Dict:
        civilizations = self._strategic_civilization_architecture(signal_payload)
        doctrines = self._doctrine_evolution_engine(civilizations, signal_payload)
        ideologies = self._ideological_intelligence_systems(civilizations, doctrines)
        memory = self._civilization_memory_architecture(civilizations, signal_payload)
        competition = self._civilization_competition_engine(civilizations, doctrines)
        governance = self._civilization_governance_systems(civilizations, competition)
        long_horizon = self._long_horizon_civilization_evolution(civilizations, signal_payload)
        meta_ecosystem = self._meta_strategic_ecosystems(civilizations, competition, doctrines)
        forecasts = self._civilization_forecasting_systems(civilizations, signal_payload)
        identities = self._persistent_strategic_identity(civilizations, doctrines, ideologies)
        narratives = self._civilization_level_narratives(civilizations, competition, doctrines, forecasts)
        balance = self._ecosystem_civilization_balance(civilizations, competition)
        experiments = self._autonomous_doctrine_experimentation(civilizations, doctrines)
        resilience = self._civilization_resilience_engine(civilizations, doctrines, governance)
        diagnostics = self._civilization_diagnostics_overlay(civilizations, doctrines, competition, resilience, balance)

        dominant = competition.get("dominant_civilization")
        self._civilization_memory.append({
            "timestamp": _utc_now(),
            "frame": self.frame_count,
            "symbol": screen_text.get("symbol") or vision.get("detected_symbol"),
            "dominant": dominant,
            "doctrine": doctrines.get(dominant, {}).get("active_doctrine") if dominant else None,
            "influence": civilizations.get(dominant, {}).get("influence") if dominant else None,
            "stability": resilience.get("civilization_stability"),
            "market_state": (signal_payload.get("institutional_market_state") or {}).get("state"),
        })

        return {
            "strategic_civilizations": civilizations,
            "doctrine_evolution": doctrines,
            "ideological_intelligence": ideologies,
            "civilization_memory": memory,
            "civilization_competition": competition,
            "civilization_governance": governance,
            "long_horizon_civilization": long_horizon,
            "meta_strategic_ecosystem": meta_ecosystem,
            "civilization_forecasts": forecasts,
            "strategic_identities": identities,
            "civilization_narratives": narratives,
            "civilization_balance": balance,
            "doctrine_experiments": experiments,
            "civilization_resilience": resilience,
            "civilization_diagnostics": diagnostics,
        }

    def _strategic_civilization_architecture(self, signal_payload: Dict) -> Dict:
        regime = (signal_payload.get("institutional_market_state") or {}).get("state")
        trend = _safe_float((signal_payload.get("probabilities") or {}).get("continuation"), 50) or 50
        reversal = _safe_float((signal_payload.get("probabilities") or {}).get("reversal"), 40) or 40
        volatility = _safe_float(signal_payload.get("volatility_score"), 40) or 40
        liquidity_bad = (signal_payload.get("cross_market_intelligence") or {}).get("liquidity_shift") == "deteriorating"
        quality = _safe_float((signal_payload.get("strategic_environment") or {}).get("overall_market_quality"), 50) or 50
        risk = _safe_float((signal_payload.get("collective_uncertainty") or {}).get("systemic_fragility"), 35) or 35
        base = {
            "trend_civilization": {
                "identity": "Trend Civilization",
                "style": "directional persistence and continuation doctrine",
                "preferred_environments": ["expansion", "accumulation", "euphoria"],
                "influence": trend * 0.48 + quality * 0.22,
                "risk_philosophy": "press winners while trend health persists",
            },
            "mean_reversion_civilization": {
                "identity": "Mean Reversion Civilization",
                "style": "fade extremes and exploit exhaustion",
                "preferred_environments": ["contraction", "distribution", "transition"],
                "influence": reversal * 0.34 + max(0.0, 100.0 - trend) * 0.26,
                "risk_philosophy": "enter only when extension risk is obvious",
            },
            "volatility_civilization": {
                "identity": "Volatility Civilization",
                "style": "range expansion, shock, and optionality thinking",
                "preferred_environments": ["panic", "expansion", "transition"],
                "influence": volatility * 0.56 + risk * 0.18,
                "risk_philosophy": "respect convexity and widen uncertainty bands",
            },
            "macro_civilization": {
                "identity": "Macro Civilization",
                "style": "top-down regime and cross-market causality",
                "preferred_environments": ["distribution", "panic", "euphoria"],
                "influence": (_safe_float((signal_payload.get("narrative_confidence") or {}).get("macro_direction"), 50) or 50) * 0.48 + quality * 0.18,
                "risk_philosophy": "avoid micro setups against macro pressure",
            },
            "liquidity_civilization": {
                "identity": "Liquidity Civilization",
                "style": "market depth, fragility, and execution viability",
                "preferred_environments": ["contraction", "panic", "distribution"],
                "influence": (72.0 if liquidity_bad else 42.0) + risk * 0.24,
                "risk_philosophy": "liquidity governs whether edge is executable",
            },
            "defensive_civilization": {
                "identity": "Defensive Civilization",
                "style": "capital preservation and uncertainty suppression",
                "preferred_environments": ["panic", "distribution", "transition"],
                "influence": risk * 0.52 + (_safe_float((signal_payload.get("uncertainty_intelligence") or {}).get("score"), 40) or 40) * 0.28,
                "risk_philosophy": "survive unclear regimes before seeking edge",
            },
            "aggressive_expansion_civilization": {
                "identity": "Aggressive Expansion Civilization",
                "style": "high-conviction offense and opportunity compounding",
                "preferred_environments": ["expansion", "euphoria", "accumulation"],
                "influence": quality * 0.44 + trend * 0.28 - risk * 0.12,
                "risk_philosophy": "increase exposure only when edge clusters align",
            },
        }
        for key, item in base.items():
            preferred = regime in item["preferred_environments"]
            item["influence"] = round(max(0.0, min(100.0, item["influence"] + (10.0 if preferred else -4.0))), 1)
            item["persistent_identity"] = key
            item["evolution_state"] = "ascending" if item["influence"] >= 68 else "declining" if item["influence"] < 38 else "stable"
        return base

    def _doctrine_evolution_engine(self, civilizations: Dict, signal_payload: Dict) -> Dict:
        doctrines = {}
        for key, civ in civilizations.items():
            influence = _safe_float(civ.get("influence"), 0) or 0
            if influence >= 72:
                doctrine = "dominant_expansion_doctrine"
                status = "successful"
            elif influence < 36:
                doctrine = "doctrine_repair_protocol"
                status = "collapsing"
            else:
                doctrine = "adaptive_selectivity_doctrine"
                status = "evolving"
            doctrines[key] = {
                "active_doctrine": doctrine,
                "strategic_principles": [civ.get("style"), civ.get("risk_philosophy")],
                "risk_philosophy": civ.get("risk_philosophy"),
                "opportunity_preference": civ.get("preferred_environments"),
                "doctrine_success": round(influence, 1),
                "doctrine_status": status,
                "evolution_pressure": round(max(0.0, 65.0 - influence), 1),
            }
        return doctrines

    @staticmethod
    def _ideological_intelligence_systems(civilizations: Dict, doctrines: Dict) -> Dict:
        ideologies = {}
        for key, civ in civilizations.items():
            ideologies[key] = {
                "strategic_belief": civ.get("style"),
                "market_assumption": f"Markets reward {civ.get('risk_philosophy')}",
                "preferred_environments": civ.get("preferred_environments"),
                "reasoning_bias": "offensive" if "aggressive" in key or "trend" in key else "defensive" if "defensive" in key or "liquidity" in key else "adaptive",
                "doctrine_conflict": doctrines.get(key, {}).get("doctrine_status") == "collapsing",
            }
        conflicts = [
            "trend_vs_mean_reversion",
            "aggressive_vs_defensive",
            "macro_vs_micro_execution",
        ]
        return {
            "civilization_ideologies": ideologies,
            "competing_ideologies": conflicts,
            "ideological_evolution": "pluralistic",
        }

    def _civilization_memory_architecture(self, civilizations: Dict, signal_payload: Dict) -> Dict:
        recent = list(self._civilization_memory)[-240:]
        victories = self._top_counts([item.get("dominant") for item in recent if (_safe_float(item.get("influence"), 0) or 0) >= 68])
        failures = self._top_counts([item.get("dominant") for item in recent if item.get("stability") in {"fragile", "unstable"}])
        lineage = self._top_counts([item.get("doctrine") for item in recent])
        return {
            "historical_victories": victories,
            "failed_regimes": failures,
            "strategic_lineage": lineage,
            "adaptation_history": recent[-8:],
            "long_term_doctrine_evolution": self._top_counts([item.get("dominant") for item in recent], 7),
        }

    @staticmethod
    def _civilization_competition_engine(civilizations: Dict, doctrines: Dict) -> Dict:
        ranked = sorted(civilizations.items(), key=lambda pair: _safe_float(pair[1].get("influence"), 0) or 0, reverse=True)
        dominant_key, dominant = ranked[0]
        runner = ranked[1] if len(ranked) > 1 else (None, {})
        spread = (_safe_float(dominant.get("influence"), 0) or 0) - (_safe_float(runner[1].get("influence"), 0) or 0)
        cooperation = [key for key, civ in civilizations.items() if key != dominant_key and abs((_safe_float(civ.get("influence"), 0) or 0) - dominant.get("influence", 0)) <= 10]
        return {
            "dominant_civilization": dominant_key,
            "dominant_identity": dominant.get("identity"),
            "influence_ranking": [{"civilization": key, "influence": civ.get("influence")} for key, civ in ranked],
            "cooperating_civilizations": cooperation[:4],
            "declining_civilizations": [key for key, civ in civilizations.items() if civ.get("evolution_state") == "declining"],
            "dominance_shift_risk": round(max(0.0, 35.0 - spread), 1),
            "doctrine_transition": doctrines.get(dominant_key, {}).get("doctrine_status"),
        }

    @staticmethod
    def _civilization_governance_systems(civilizations: Dict, competition: Dict) -> Dict:
        dominant = competition.get("dominant_civilization")
        dominant_influence = next((item.get("influence") for item in competition.get("influence_ranking", []) if item.get("civilization") == dominant), 0)
        drift = len(competition.get("declining_civilizations") or [])
        controls = []
        if dominant_influence >= 82:
            controls.append("anti_monoculture_limit")
        if drift >= 3:
            controls.append("doctrine_repair_required")
        if competition.get("dominance_shift_risk", 0) >= 25:
            controls.append("transition_monitoring")
        return {
            "internal_governance": "restricted" if controls else "open",
            "doctrine_stability_controls": controls,
            "adaptation_safeguards": controls,
            "ideological_drift_monitoring": "active" if drift else "watching",
            "governance_confidence": round(max(0.0, 100.0 - len(controls) * 16.0), 1),
        }

    @staticmethod
    def _long_horizon_civilization_evolution(civilizations: Dict, signal_payload: Dict) -> Dict:
        market_state = (signal_payload.get("institutional_market_state") or {}).get("state")
        mapping = {
            "euphoria": "aggressive_expansion_civilization",
            "expansion": "trend_civilization",
            "panic": "defensive_civilization",
            "distribution": "macro_civilization",
            "contraction": "mean_reversion_civilization",
        }
        favored = mapping.get(market_state, "liquidity_civilization")
        return {
            "bull_market_civilization": "aggressive_expansion_civilization",
            "bear_market_civilization": "defensive_civilization",
            "panic_regime_civilization": "defensive_civilization",
            "liquidity_crisis_civilization": "liquidity_civilization",
            "volatility_expansion_civilization": "volatility_civilization",
            "current_long_horizon_favored": favored,
        }

    @staticmethod
    def _meta_strategic_ecosystems(civilizations: Dict, competition: Dict, doctrines: Dict) -> Dict:
        dominant = competition.get("dominant_civilization")
        cooperators = competition.get("cooperating_civilizations") or []
        hybrids = [f"{dominant}+{cooperator}" for cooperator in cooperators[:2] if dominant]
        splits = [key for key, doc in doctrines.items() if doc.get("doctrine_status") == "collapsing"]
        return {
            "merge_candidates": hybrids,
            "split_candidates": splits,
            "hybrid_civilizations": hybrids,
            "emergent_doctrines": [f"hybrid_{item}" for item in hybrids],
        }

    @staticmethod
    def _civilization_forecasting_systems(civilizations: Dict, signal_payload: Dict) -> Dict:
        forecasts = {}
        uncertainty = _safe_float((signal_payload.get("collective_uncertainty") or {}).get("systemic_fragility"), 35) or 35
        for key, civ in civilizations.items():
            influence = _safe_float(civ.get("influence"), 0) or 0
            forecasts[key] = {
                "future_dominance_probability": round(max(0.0, min(100.0, influence * 0.72 + (20.0 if civ.get("evolution_state") == "ascending" else 0.0))), 1),
                "regime_suitability": civ.get("preferred_environments"),
                "adaptation_probability": round(max(0.0, min(100.0, 100.0 - uncertainty + influence * 0.18)), 1),
                "collapse_risk": round(max(0.0, min(100.0, uncertainty * 0.36 + max(0.0, 45.0 - influence))), 1),
            }
        return forecasts

    @staticmethod
    def _persistent_strategic_identity(civilizations: Dict, doctrines: Dict, ideologies: Dict) -> Dict:
        return {
            key: {
                "identity": civ.get("identity"),
                "market_personality": civ.get("style"),
                "cognitive_traits": [ideologies.get("civilization_ideologies", {}).get(key, {}).get("reasoning_bias"), doctrines.get(key, {}).get("active_doctrine")],
                "decision_structure": civ.get("risk_philosophy"),
            }
            for key, civ in civilizations.items()
        }

    @staticmethod
    def _civilization_level_narratives(civilizations: Dict, competition: Dict, doctrines: Dict, forecasts: Dict) -> Dict:
        dominant = competition.get("dominant_civilization")
        dominant_name = competition.get("dominant_identity") or dominant
        conflict = len(competition.get("cooperating_civilizations") or []) + len(competition.get("declining_civilizations") or [])
        doctrine = doctrines.get(dominant, {}).get("active_doctrine") if dominant else None
        return {
            "dominant_civilization_narrative": f"{dominant_name} currently shapes strategic culture through {doctrine}",
            "ideological_conflict_summary": f"{conflict} civilizations are contesting or declining",
            "strategic_transition_alert": competition.get("dominance_shift_risk", 0) >= 24,
            "doctrine_evolution_report": doctrines.get(dominant, {}) if dominant else {},
        }

    @staticmethod
    def _ecosystem_civilization_balance(civilizations: Dict, competition: Dict) -> Dict:
        influences = [_safe_float(civ.get("influence"), 0) or 0 for civ in civilizations.values()]
        total = sum(influences) or 1.0
        max_share = max(influences) / total * 100.0 if influences else 0
        stagnation = sum(1 for civ in civilizations.values() if civ.get("evolution_state") == "stable") >= len(civilizations) - 1
        controls = []
        if max_share >= 32:
            controls.append("monoculture_prevention")
        if stagnation:
            controls.append("anti_stagnation_experiment")
        return {
            "ideological_diversity": round(max(0.0, 100.0 - max_share), 1),
            "runaway_dominance_risk": round(max_share, 1),
            "strategic_stagnation": stagnation,
            "collective_overfitting_risk": max_share >= 36,
            "balance_controls": controls,
        }

    def _autonomous_doctrine_experimentation(self, civilizations: Dict, doctrines: Dict) -> Dict:
        candidates = []
        for key, doc in doctrines.items():
            if doc.get("doctrine_status") in {"collapsing", "evolving"}:
                candidates.append({
                    "civilization": key,
                    "experiment": f"alternative_{doc.get('active_doctrine')}",
                    "score": round(max(0.0, 100.0 - doc.get("evolution_pressure", 0)), 1),
                })
        candidates = sorted(candidates, key=lambda item: item.get("score", 0), reverse=True)[:4]
        if candidates:
            self._doctrine_experiments.append({"frame": self.frame_count, **candidates[0]})
        return {
            "active_doctrine_experiments": candidates,
            "strategic_revolutions": [item for item in candidates if item.get("score", 0) >= 68],
            "experiment_history": list(self._doctrine_experiments)[-8:],
        }

    @staticmethod
    def _civilization_resilience_engine(civilizations: Dict, doctrines: Dict, governance: Dict) -> Dict:
        fragility = []
        corruption = []
        for key, civ in civilizations.items():
            influence = _safe_float(civ.get("influence"), 0) or 0
            if influence < 34:
                fragility.append(key)
            if doctrines.get(key, {}).get("doctrine_status") == "collapsing":
                corruption.append(key)
        collapse_risk = min(100.0, len(fragility) * 14.0 + len(corruption) * 18.0 + (18.0 if governance.get("internal_governance") == "restricted" else 0.0))
        return {
            "fragile_civilizations": fragility,
            "doctrine_instability": corruption,
            "strategic_collapse_risk": round(collapse_risk, 1),
            "ideological_corruption": corruption,
            "civilization_stability": "fragile" if collapse_risk >= 55 else "guarded" if collapse_risk >= 32 else "stable",
        }

    @staticmethod
    def _civilization_diagnostics_overlay(civilizations: Dict, doctrines: Dict, competition: Dict, resilience: Dict, balance: Dict) -> Dict:
        dominant = competition.get("dominant_civilization")
        return {
            "dominant_civilization": competition.get("dominant_identity") or dominant,
            "dominant_key": dominant,
            "doctrine_stability": doctrines.get(dominant, {}).get("doctrine_status") if dominant else None,
            "ideological_conflict_level": round(min(100.0, len(competition.get("cooperating_civilizations") or []) * 14.0 + competition.get("dominance_shift_risk", 0)), 1),
            "civilization_evolution_state": civilizations.get(dominant, {}).get("evolution_state") if dominant else None,
            "strategic_lineage": doctrines.get(dominant, {}).get("active_doctrine") if dominant else None,
            "adaptation_pressure": doctrines.get(dominant, {}).get("evolution_pressure") if dominant else None,
            "civilization_influence_map": {key: civ.get("influence") for key, civ in civilizations.items()},
            "civilization_stability": resilience.get("civilization_stability"),
            "ideological_diversity": balance.get("ideological_diversity"),
        }

    def _synthetic_economic_reality_layer(self, vision: Dict, screen_text: Dict, signal_payload: Dict, indicators: Dict) -> Dict:
        world = self._synthetic_economic_world_engine(signal_payload)
        markets = self._autonomous_synthetic_markets(world, signal_payload)
        civ_economies = self._artificial_civilization_economies(signal_payload, world, markets)
        doctrine_sim = self._economic_doctrine_simulation(civ_economies, signal_payload)
        macro_events = self._synthetic_macro_events(world, markets)
        ecology = self._autonomous_market_ecology(civ_economies, markets)
        memory = self._civilization_economic_memory(civ_economies)
        forecasting = self._synthetic_reality_forecasting(world, markets, macro_events)
        governance = self._economic_governance_systems(world, macro_events, doctrine_sim)
        societies = self._emergent_financial_societies(civ_economies, ecology)
        simulations = self._civilization_scale_simulations(world, civ_economies, macro_events)
        narratives = self._synthetic_economic_narratives(world, civ_economies, macro_events, simulations)
        stress = self._artificial_market_stress_testing(civ_economies, macro_events, ecology)
        evolution = self._synthetic_adaptive_evolution(civ_economies, doctrine_sim, stress)
        diagnostics = self._synthetic_reality_diagnostics_overlay(world, civ_economies, macro_events, stress, ecology)

        self._synthetic_economy_memory.append({
            "timestamp": _utc_now(),
            "frame": self.frame_count,
            "world": world.get("world_state"),
            "health": world.get("synthetic_economy_health"),
            "dominant_economy": diagnostics.get("dominant_civilization_economy"),
            "fragility": diagnostics.get("systemic_fragility"),
            "collapse_risk": diagnostics.get("collapse_risk"),
            "macro_cycle": world.get("macro_cycle"),
        })

        return {
            "synthetic_economic_world": world,
            "synthetic_markets": markets,
            "civilization_economies": civ_economies,
            "economic_doctrine_simulation": doctrine_sim,
            "synthetic_macro_events": macro_events,
            "market_ecology": ecology,
            "civilization_economic_memory": memory,
            "synthetic_reality_forecast": forecasting,
            "economic_governance": governance,
            "emergent_financial_societies": societies,
            "civilization_scale_simulation": simulations,
            "synthetic_economic_narratives": narratives,
            "synthetic_stress_tests": stress,
            "synthetic_adaptive_evolution": evolution,
            "synthetic_reality_diagnostics": diagnostics,
        }

    @staticmethod
    def _synthetic_economic_world_engine(signal_payload: Dict) -> Dict:
        volatility = _safe_float(signal_payload.get("volatility_score"), 40) or 40
        fragility = _safe_float((signal_payload.get("collective_uncertainty") or {}).get("systemic_fragility"), 35) or 35
        liquidity = (signal_payload.get("cross_market_intelligence") or {}).get("liquidity_shift")
        market_quality = _safe_float((signal_payload.get("strategic_environment") or {}).get("overall_market_quality"), 50) or 50
        cycle_force = market_quality - fragility * 0.42 + (12 if liquidity == "stable" else -14 if liquidity == "deteriorating" else 0)
        if cycle_force >= 64:
            cycle = "euphoric_expansion"
        elif cycle_force >= 48:
            cycle = "capital_expansion"
        elif cycle_force <= 25:
            cycle = "synthetic_recession"
        elif volatility >= 68:
            cycle = "volatility_shock_cycle"
        else:
            cycle = "balanced_transition"
        inflation = max(0.0, min(100.0, volatility * 0.38 + fragility * 0.22))
        capital_flow = max(0.0, min(100.0, market_quality * 0.52 + (100.0 - fragility) * 0.24))
        health = max(0.0, min(100.0, capital_flow * 0.45 + market_quality * 0.30 + max(0.0, 100.0 - inflation) * 0.25))
        return {
            "world_state": cycle,
            "liquidity_system": liquidity or "synthetic_stable",
            "inflation_dynamics": round(inflation, 1),
            "capital_flows": round(capital_flow, 1),
            "supply_demand_structure": "demand_led" if capital_flow >= 58 else "supply_constrained" if liquidity == "deteriorating" else "balanced",
            "volatility_regime": "explosive" if volatility >= 72 else "elevated" if volatility >= 50 else "contained",
            "macro_cycle": cycle,
            "synthetic_economy_health": round(health, 1),
        }

    @staticmethod
    def _autonomous_synthetic_markets(world: Dict, signal_payload: Dict) -> Dict:
        health = _safe_float(world.get("synthetic_economy_health"), 50) or 50
        inflation = _safe_float(world.get("inflation_dynamics"), 30) or 30
        volatility_regime = world.get("volatility_regime")
        markets = {
            "synthetic_equities": {
                "structure": "growth_led" if health >= 62 else "defensive_rotation",
                "capitalization_flow": round(health * 0.72, 1),
                "emergent_behavior": "index_momentum" if health >= 62 else "quality_filtering",
            },
            "synthetic_crypto": {
                "structure": "speculative_beta" if volatility_regime != "contained" else "range_bound_liquidity",
                "capitalization_flow": round(max(0.0, health * 0.55 + inflation * 0.20), 1),
                "emergent_behavior": "bubble_potential" if inflation >= 45 and health >= 55 else "risk_appetite_probe",
            },
            "synthetic_forex": {
                "structure": "carry_rotation" if inflation < 45 else "currency_stress",
                "capitalization_flow": round(max(0.0, 100.0 - inflation * 0.62), 1),
                "emergent_behavior": "macro_hedging",
            },
            "synthetic_commodities": {
                "structure": "inflation_hedge" if inflation >= 45 else "demand_tracking",
                "capitalization_flow": round(max(0.0, inflation * 0.74 + health * 0.18), 1),
                "emergent_behavior": "supply_shock_memory" if inflation >= 55 else "cycle_confirmation",
            },
            "synthetic_derivatives": {
                "structure": "convexity_demand" if volatility_regime in {"explosive", "elevated"} else "yield_enhancement",
                "capitalization_flow": round((_safe_float(signal_payload.get("risk_score"), 40) or 40) * 0.58 + inflation * 0.16, 1),
                "emergent_behavior": "tail_risk_pricing" if volatility_regime == "explosive" else "volatility_carry",
            },
        }
        return markets

    @staticmethod
    def _artificial_civilization_economies(signal_payload: Dict, world: Dict, markets: Dict) -> Dict:
        civilizations = signal_payload.get("strategic_civilizations") or {}
        economies = {}
        health = _safe_float(world.get("synthetic_economy_health"), 50) or 50
        for key, civ in civilizations.items():
            influence = _safe_float(civ.get("influence"), 0) or 0
            risk_bias = 1.18 if "aggressive" in key or "trend" in key else 0.78 if "defensive" in key else 1.0
            capital = max(0.0, min(100.0, influence * 0.58 + health * 0.28 * risk_bias))
            boom = capital >= 68 and health >= 58
            crash = capital < 34 or world.get("macro_cycle") == "synthetic_recession"
            economies[key] = {
                "capital": round(capital, 1),
                "trade_activity": "expanding" if boom else "contracting" if crash else "selective",
                "economic_state": "boom" if boom else "crash" if crash else "equilibrium",
                "doctrine_economics": civ.get("risk_philosophy"),
                "wealth_share": round(capital, 1),
            }
        return economies

    @staticmethod
    def _economic_doctrine_simulation(civ_economies: Dict, signal_payload: Dict) -> Dict:
        doctrine_tests = {
            "aggressive_expansion": ["trend_civilization", "aggressive_expansion_civilization"],
            "defensive_preservation": ["defensive_civilization", "liquidity_civilization"],
            "volatility_harvesting": ["volatility_civilization"],
            "liquidity_dominance": ["liquidity_civilization"],
            "macro_control": ["macro_civilization"],
            "risk_minimization": ["defensive_civilization", "mean_reversion_civilization"],
        }
        results = {}
        for doctrine, civs in doctrine_tests.items():
            values = [_safe_float(civ_economies.get(civ, {}).get("capital"), 0) or 0 for civ in civs]
            success = sum(values) / max(1, len(values))
            fragility = max(0.0, 100.0 - success)
            results[doctrine] = {
                "doctrine_success": round(success, 1),
                "systemic_fragility": round(fragility, 1),
                "collapse_probability": round(min(100.0, fragility * 0.62), 1),
            }
        return results

    @staticmethod
    def _synthetic_macro_events(world: Dict, markets: Dict) -> Dict:
        inflation = _safe_float(world.get("inflation_dynamics"), 0) or 0
        health = _safe_float(world.get("synthetic_economy_health"), 50) or 50
        volatility = world.get("volatility_regime")
        bubble = markets.get("synthetic_crypto", {}).get("emergent_behavior") == "bubble_potential"
        events = {
            "synthetic_recession": max(0.0, 70.0 - health),
            "liquidity_crisis": 68.0 if world.get("liquidity_system") == "deteriorating" else 22.0,
            "inflation_shock": inflation,
            "volatility_explosion": 76.0 if volatility == "explosive" else 42.0 if volatility == "elevated" else 18.0,
            "speculative_bubble": 72.0 if bubble else 26.0,
            "panic_cascade": max(0.0, 70.0 - health + (18.0 if volatility == "explosive" else 0.0)),
            "euphoric_expansion": health if world.get("macro_cycle") in {"euphoric_expansion", "capital_expansion"} else health * 0.42,
        }
        dominant = max(events, key=events.get)
        return {
            "events": {key: round(value, 1) for key, value in events.items()},
            "dominant_event": dominant,
            "dominant_probability": round(events[dominant], 1),
        }

    @staticmethod
    def _autonomous_market_ecology(civ_economies: Dict, markets: Dict) -> Dict:
        ranked = sorted(civ_economies.items(), key=lambda pair: _safe_float(pair[1].get("capital"), 0) or 0, reverse=True)
        predators = [key for key, value in ranked if value.get("capital", 0) >= 64]
        prey = [key for key, value in ranked if value.get("capital", 0) < 38]
        migration_target = max(markets.items(), key=lambda pair: _safe_float(pair[1].get("capitalization_flow"), 0) or 0)[0] if markets else None
        extinct = [key for key, value in ranked if value.get("economic_state") == "crash"]
        return {
            "predator_civilizations": predators[:4],
            "prey_civilizations": prey[:4],
            "capital_migration_target": migration_target,
            "strategy_extinction_candidates": extinct[:4],
            "ecosystem_competition": "intense" if len(predators) >= 2 and prey else "balanced",
            "emergent_market_adaptation": "capital_chases_strength" if migration_target else "forming",
        }

    def _civilization_economic_memory(self, civ_economies: Dict) -> Dict:
        recent = list(self._synthetic_economy_memory)[-240:]
        collapses = self._top_counts([item.get("dominant_economy") for item in recent if (_safe_float(item.get("collapse_risk"), 0) or 0) >= 58])
        expansions = self._top_counts([item.get("dominant_economy") for item in recent if (_safe_float(item.get("health"), 0) or 0) >= 65])
        return {
            "economic_collapses": collapses,
            "successful_expansions": expansions,
            "failed_doctrines": self._top_counts([item.get("world") for item in recent if (_safe_float(item.get("fragility"), 0) or 0) >= 62]),
            "crisis_survival_patterns": self._top_counts([item.get("macro_cycle") for item in recent if (_safe_float(item.get("health"), 0) or 0) >= 55]),
            "long_term_economic_evolution": recent[-8:],
        }

    @staticmethod
    def _synthetic_reality_forecasting(world: Dict, markets: Dict, macro_events: Dict) -> Dict:
        dominant = macro_events.get("dominant_event")
        health = _safe_float(world.get("synthetic_economy_health"), 50) or 50
        return {
            "synthetic_economy_forecast": "expansion" if health >= 62 else "contraction" if health < 42 else "transition",
            "competing_futures": [
                {"future": "boom_extension", "probability": round(max(0.0, health * 0.72), 1)},
                {"future": "crisis_transition", "probability": round(_safe_float(macro_events.get("dominant_probability"), 0) or 0, 1)},
                {"future": "market_ecology_rotation", "probability": round(max(0.0, 100.0 - health) * 0.58, 1)},
            ],
            "pre_crisis_adaptation": "defensive" if dominant in {"liquidity_crisis", "panic_cascade", "synthetic_recession"} else "offensive_selective",
        }

    @staticmethod
    def _economic_governance_systems(world: Dict, macro_events: Dict, doctrine_sim: Dict) -> Dict:
        systemic = max((_safe_float(item.get("systemic_fragility"), 0) or 0) for item in doctrine_sim.values()) if doctrine_sim else 0
        event_risk = _safe_float(macro_events.get("dominant_probability"), 0) or 0
        safeguards = []
        if systemic >= 62:
            safeguards.append("systemic_risk_controls")
        if event_risk >= 68:
            safeguards.append("anti_collapse_safeguards")
        if world.get("liquidity_system") == "deteriorating":
            safeguards.append("synthetic_liquidity_regulation")
        return {
            "synthetic_regulation": "restrictive" if safeguards else "adaptive",
            "systemic_risk_controls": safeguards,
            "anti_collapse_safeguards": safeguards,
            "stability_mechanisms": ["capital_buffer", "doctrine_quarantine"] if safeguards else ["monitoring"],
            "governance_state": "intervening" if safeguards else "observing",
        }

    @staticmethod
    def _emergent_financial_societies(civ_economies: Dict, ecology: Dict) -> Dict:
        predators = ecology.get("predator_civilizations") or []
        defensive = [key for key in civ_economies if "defensive" in key or "liquidity" in key]
        alliances = []
        if predators:
            alliances.append({"bloc": "expansion_bloc", "members": predators[:3]})
        if defensive:
            alliances.append({"bloc": "stability_bloc", "members": defensive[:3]})
        return {
            "alliances": alliances,
            "economic_blocs": alliances,
            "competing_financial_cultures": ["expansionary", "defensive", "volatility_harvesting"],
            "unique_market_identities": {key: value.get("economic_state") for key, value in civ_economies.items()},
        }

    @staticmethod
    def _civilization_scale_simulations(world: Dict, civ_economies: Dict, macro_events: Dict) -> Dict:
        cycles = []
        base_health = _safe_float(world.get("synthetic_economy_health"), 50) or 50
        event_pressure = _safe_float(macro_events.get("dominant_probability"), 0) or 0
        for index in range(1, 5):
            cycle_health = max(0.0, min(100.0, base_health - event_pressure * 0.08 * index + index * 2.5))
            cycles.append({
                "cycle": index,
                "health": round(cycle_health, 1),
                "regime": "rise" if cycle_health >= 62 else "fall" if cycle_health < 40 else "transition",
            })
        rising = [key for key, value in civ_economies.items() if value.get("economic_state") == "boom"]
        falling = [key for key, value in civ_economies.items() if value.get("economic_state") == "crash"]
        return {
            "multi_cycle_simulation": cycles,
            "long_horizon_economic_evolution": cycles[-1],
            "synthetic_regime_transitions": [cycle for cycle in cycles if cycle.get("regime") == "transition"],
            "civilization_rise_dynamics": rising,
            "civilization_fall_dynamics": falling,
        }

    @staticmethod
    def _synthetic_economic_narratives(world: Dict, civ_economies: Dict, macro_events: Dict, simulations: Dict) -> Dict:
        dominant = max(civ_economies.items(), key=lambda pair: _safe_float(pair[1].get("capital"), 0) or 0)[0] if civ_economies else None
        event = macro_events.get("dominant_event")
        bubble = macro_events.get("events", {}).get("speculative_bubble", 0) >= 60
        return {
            "global_synthetic_economy_summary": f"Synthetic economy is in {world.get('macro_cycle')} with {event} as dominant macro pressure",
            "civilization_dominance_report": f"{dominant} controls the strongest synthetic capital base",
            "systemic_fragility_warning": event if macro_events.get("dominant_probability", 0) >= 65 else None,
            "emerging_speculative_bubbles": ["synthetic_crypto"] if bubble else [],
            "synthetic_macro_outlook": simulations.get("long_horizon_economic_evolution", {}).get("regime"),
        }

    def _artificial_market_stress_testing(self, civ_economies: Dict, macro_events: Dict, ecology: Dict) -> Dict:
        event_pressure = _safe_float(macro_events.get("dominant_probability"), 0) or 0
        tests = {
            "extreme_volatility": event_pressure * 0.82,
            "liquidity_collapse": macro_events.get("events", {}).get("liquidity_crisis", 0),
            "regime_shift": macro_events.get("events", {}).get("synthetic_recession", 0),
            "correlated_panic": macro_events.get("events", {}).get("panic_cascade", 0),
            "systemic_contagion": len(ecology.get("prey_civilizations") or []) * 18.0 + event_pressure * 0.22,
        }
        weakest = [key for key, value in civ_economies.items() if value.get("capital", 0) < 42]
        if max(tests.values() or [0]) >= 65:
            self._synthetic_stress_events.append({"frame": self.frame_count, "dominant_stress": max(tests, key=tests.get), "weakest": weakest[:3]})
        return {
            "stress_tests": {key: round(min(100.0, value), 1) for key, value in tests.items()},
            "weak_civilizations": weakest[:5],
            "stress_state": "critical" if max(tests.values() or [0]) >= 72 else "elevated" if max(tests.values() or [0]) >= 52 else "contained",
            "recent_stress_events": list(self._synthetic_stress_events)[-6:],
        }

    @staticmethod
    def _synthetic_adaptive_evolution(civ_economies: Dict, doctrine_sim: Dict, stress: Dict) -> Dict:
        redesign = [name for name, result in doctrine_sim.items() if result.get("collapse_probability", 0) >= 50]
        resilient = [key for key, value in civ_economies.items() if value.get("capital", 0) >= 62 and stress.get("stress_state") != "critical"]
        return {
            "economic_structure_evolution": "crisis_redesign" if stress.get("stress_state") == "critical" else "adaptive_iteration",
            "doctrine_redesign": redesign[:5],
            "artificial_crisis_adaptation": stress.get("stress_state"),
            "resilient_market_cultures": resilient[:5],
        }

    @staticmethod
    def _synthetic_reality_diagnostics_overlay(world: Dict, civ_economies: Dict, macro_events: Dict, stress: Dict, ecology: Dict) -> Dict:
        dominant = max(civ_economies.items(), key=lambda pair: _safe_float(pair[1].get("capital"), 0) or 0) if civ_economies else (None, {})
        wealth_total = sum(_safe_float(value.get("capital"), 0) or 0 for value in civ_economies.values()) or 1.0
        wealth = {key: round((_safe_float(value.get("capital"), 0) or 0) / wealth_total * 100.0, 1) for key, value in civ_economies.items()}
        collapse = max(stress.get("stress_tests", {}).values() or [0])
        return {
            "synthetic_economy_health": world.get("synthetic_economy_health"),
            "dominant_civilization_economy": dominant[0],
            "systemic_fragility": round(max(macro_events.get("dominant_probability", 0), collapse), 1),
            "synthetic_liquidity_state": world.get("liquidity_system"),
            "macro_cycle": world.get("macro_cycle"),
            "civilization_wealth_distribution": wealth,
            "collapse_risk": round(collapse, 1),
            "emergent_economic_behavior": ecology.get("emergent_market_adaptation"),
        }

    def _economic_multiverse_layer(self, vision: Dict, screen_text: Dict, signal_payload: Dict, indicators: Dict) -> Dict:
        universes = self._economic_multiverse_engine(signal_payload)
        realities = self._alternate_financial_reality_systems(universes)
        physics = self._universe_specific_market_physics(universes, signal_payload)
        civilization_evolution = self._comparative_civilization_evolution(universes, signal_payload)
        laws = self._universal_strategic_law_discovery(universes, civilization_evolution)
        meta_sim = self._meta_economic_simulation_layer(universes, civilization_evolution, laws)
        cycles = self._universe_birth_evolution_collapse_cycles(universes, physics)
        memory = self._multiverse_strategic_memory(universes, civilization_evolution, cycles)
        experiments = self._autonomous_universe_experimentation(universes, laws)
        governance = self._multiverse_governance_systems(universes, cycles, laws)
        forecasts = self._cross_universe_forecasting(universes, civilization_evolution, cycles)
        narratives = self._emergent_multiverse_narratives(universes, civilization_evolution, forecasts, governance)
        transcendence = self._strategic_transcendence_analysis(laws, civilization_evolution)
        adaptation = self._autonomous_reality_adaptation(civilization_evolution, transcendence, governance)
        diagnostics = self._multiverse_diagnostics_overlay(universes, cycles, laws, forecasts, transcendence, governance)

        dominant = diagnostics.get("dominant_universe")
        self._multiverse_memory.append({
            "timestamp": _utc_now(),
            "frame": self.frame_count,
            "dominant_universe": dominant,
            "stability": diagnostics.get("universe_stability"),
            "entropy": diagnostics.get("multiverse_entropy"),
            "transcendence": diagnostics.get("strategic_transcendence"),
            "convergence": diagnostics.get("cross_universe_convergence"),
        })

        return {
            "economic_multiverse": universes,
            "alternate_financial_realities": realities,
            "universe_market_physics": physics,
            "comparative_civilization_evolution": civilization_evolution,
            "universal_strategic_laws": laws,
            "meta_economic_simulation": meta_sim,
            "universe_lifecycle": cycles,
            "multiverse_memory": memory,
            "universe_experiments": experiments,
            "multiverse_governance": governance,
            "cross_universe_forecast": forecasts,
            "multiverse_narratives": narratives,
            "strategic_transcendence": transcendence,
            "reality_adaptation": adaptation,
            "multiverse_diagnostics": diagnostics,
        }

    def _economic_multiverse_engine(self, signal_payload: Dict) -> Dict:
        base_health = _safe_float((signal_payload.get("synthetic_reality_diagnostics") or {}).get("synthetic_economy_health"), 50) or 50
        fragility = _safe_float((signal_payload.get("synthetic_reality_diagnostics") or {}).get("systemic_fragility"), 40) or 40
        uncertainty = _safe_float((signal_payload.get("collective_uncertainty") or {}).get("systemic_fragility"), 35) or 35
        templates = {
            "scarcity_universe": {"liquidity": 28, "volatility": 58, "incentive": "resource_control", "macro": "supply_shock_cycles"},
            "abundance_universe": {"liquidity": 82, "volatility": 26, "incentive": "innovation_speed", "macro": "productivity_expansion"},
            "hyper_volatile_universe": {"liquidity": 48, "volatility": 88, "incentive": "convexity_capture", "macro": "boom_crash_spirals"},
            "ultra_stable_universe": {"liquidity": 72, "volatility": 14, "incentive": "yield_efficiency", "macro": "slow_equilibrium"},
            "sentiment_dominant_universe": {"liquidity": 56, "volatility": 62, "incentive": "narrative_control", "macro": "belief_cycles"},
            "ai_controlled_universe": {"liquidity": 68, "volatility": 34, "incentive": "optimization_governance", "macro": "algorithmic_stability"},
            "decentralized_swarm_universe": {"liquidity": 60, "volatility": 54, "incentive": "network_adaptation", "macro": "swarm_rotation"},
            "synthetic_resource_universe": {"liquidity": 42, "volatility": 46, "incentive": "resource_conversion", "macro": "inventory_cycles"},
        }
        universes = {}
        for name, laws in templates.items():
            stability = max(0.0, min(100.0, base_health * 0.34 + laws["liquidity"] * 0.28 + max(0.0, 100.0 - laws["volatility"]) * 0.20 - fragility * 0.12))
            entropy = max(0.0, min(100.0, laws["volatility"] * 0.42 + uncertainty * 0.28 + fragility * 0.18))
            universes[name] = {
                "market_laws": laws,
                "liquidity_mechanics": "scarce" if laws["liquidity"] < 45 else "abundant" if laws["liquidity"] > 70 else "adaptive",
                "volatility_behavior": "chaotic" if laws["volatility"] >= 70 else "calm" if laws["volatility"] <= 25 else "cyclical",
                "strategic_incentives": laws["incentive"],
                "macroeconomic_dynamics": laws["macro"],
                "universe_stability": round(stability, 1),
                "universe_entropy": round(entropy, 1),
            }
        return universes

    @staticmethod
    def _alternate_financial_reality_systems(universes: Dict) -> Dict:
        return {
            name: {
                "reality_type": name,
                "financial_logic": data.get("strategic_incentives"),
                "market_identity": data.get("macroeconomic_dynamics"),
                "dominant_constraint": data.get("liquidity_mechanics"),
                "dominant_risk": data.get("volatility_behavior"),
            }
            for name, data in universes.items()
        }

    @staticmethod
    def _universe_specific_market_physics(universes: Dict, signal_payload: Dict) -> Dict:
        physics = {}
        for name, data in universes.items():
            laws = data.get("market_laws") or {}
            liquidity = _safe_float(laws.get("liquidity"), 50) or 50
            volatility = _safe_float(laws.get("volatility"), 50) or 50
            expansion = max(0.0, min(100.0, liquidity * 0.34 + (100.0 - volatility) * 0.18 + data.get("universe_stability", 0) * 0.32))
            collapse = max(0.0, min(100.0, volatility * 0.42 + (100.0 - liquidity) * 0.26 + data.get("universe_entropy", 0) * 0.18))
            physics[name] = {
                "trading_behavior": "momentum_chasing" if volatility >= 60 else "carry_optimization" if liquidity >= 70 else "scarcity_arbitrage",
                "capital_dynamics": "fast_rotation" if volatility >= 60 else "steady_compounding" if liquidity >= 65 else "hoarding",
                "collapse_mechanism": "liquidity_vacuum" if liquidity < 45 else "volatility_spiral" if volatility >= 70 else "stagnation",
                "expansion_cycle": round(expansion, 1),
                "strategic_equilibrium": "unstable" if collapse >= 62 else "stable" if expansion >= 62 else "contested",
                "collapse_pressure": round(collapse, 1),
            }
        return physics

    @staticmethod
    def _comparative_civilization_evolution(universes: Dict, signal_payload: Dict) -> Dict:
        civilizations = signal_payload.get("strategic_civilizations") or {}
        evolution = {}
        for universe, data in universes.items():
            laws = data.get("market_laws") or {}
            volatility = laws.get("volatility", 50)
            liquidity = laws.get("liquidity", 50)
            civ_scores = {}
            for key, civ in civilizations.items():
                influence = _safe_float(civ.get("influence"), 0) or 0
                if "volatility" in key:
                    modifier = volatility * 0.22
                elif "liquidity" in key:
                    modifier = liquidity * 0.22
                elif "defensive" in key:
                    modifier = (100.0 - data.get("universe_stability", 50)) * 0.18
                elif "aggressive" in key or "trend" in key:
                    modifier = data.get("universe_stability", 50) * 0.18
                else:
                    modifier = 10.0
                civ_scores[key] = round(max(0.0, min(100.0, influence * 0.58 + modifier)), 1)
            dominant = max(civ_scores, key=civ_scores.get) if civ_scores else None
            evolution[universe] = {
                "civilization_scores": civ_scores,
                "dominant_civilization": dominant,
                "adapted_doctrine": f"{dominant}_localized_doctrine" if dominant else None,
                "divergent_path": data.get("strategic_incentives"),
                "survival_probability": civ_scores.get(dominant) if dominant else None,
            }
        return evolution

    @staticmethod
    def _universal_strategic_law_discovery(universes: Dict, evolution: Dict) -> Dict:
        dominant_counts: Dict[str, int] = {}
        collapse_patterns = []
        resilient = []
        for name, universe in universes.items():
            dom = (evolution.get(name) or {}).get("dominant_civilization")
            if dom:
                dominant_counts[dom] = dominant_counts.get(dom, 0) + 1
            if universe.get("universe_entropy", 0) >= 64:
                collapse_patterns.append("entropy_precedes_collapse")
            if universe.get("universe_stability", 0) >= 62:
                resilient.append("liquidity_plus_low_entropy")
        invariants = []
        if resilient:
            invariants.append("stable_liquidity_supports_survival")
        if collapse_patterns:
            invariants.append("entropy_accumulation_precedes_fragility")
        if dominant_counts:
            top = max(dominant_counts, key=dominant_counts.get)
            invariants.append(f"{top}_generalizes_across_realities")
        return {
            "invariant_strategic_principles": invariants,
            "recurring_survival_behaviors": list(set(resilient)) or ["adaptive_diversity"],
            "universal_collapse_patterns": list(set(collapse_patterns)) or ["overconcentration_risk"],
            "resilient_doctrine_structures": [key for key, count in dominant_counts.items() if count >= 2],
            "persistent_market_truths": invariants[:4],
            "dominant_counts": dominant_counts,
        }

    @staticmethod
    def _meta_economic_simulation_layer(universes: Dict, evolution: Dict, laws: Dict) -> Dict:
        migrations = []
        contamination = []
        for universe, evo in evolution.items():
            dom = evo.get("dominant_civilization")
            if dom and evo.get("survival_probability", 0) >= 62:
                migrations.append({"from": universe, "civilization": dom, "transferability": evo.get("survival_probability")})
            if universes.get(universe, {}).get("universe_entropy", 0) >= 62:
                contamination.append(universe)
        return {
            "universe_interactions": migrations[:5],
            "doctrine_migration": migrations[:5],
            "cross_universe_contamination": contamination[:5],
            "successful_civilization_transfer": migrations[:3],
            "meta_economic_pressure": round(min(100.0, len(contamination) * 12.0 + len(migrations) * 6.0), 1),
        }

    @staticmethod
    def _universe_birth_evolution_collapse_cycles(universes: Dict, physics: Dict) -> Dict:
        cycles = {}
        for name, universe in universes.items():
            stability = _safe_float(universe.get("universe_stability"), 0) or 0
            entropy = _safe_float(universe.get("universe_entropy"), 0) or 0
            collapse = _safe_float((physics.get(name) or {}).get("collapse_pressure"), 0) or 0
            if collapse >= 72:
                state = "collapse"
            elif entropy >= 66:
                state = "fragment"
            elif stability >= 68:
                state = "stabilize"
            elif stability >= 52:
                state = "expand"
            else:
                state = "emerge"
            cycles[name] = {
                "cycle_state": state,
                "resilience": round(stability, 1),
                "systemic_fragility": round(max(entropy, collapse), 1),
                "civilization_survival_probability": round(max(0.0, stability - collapse * 0.22), 1),
            }
        return cycles

    def _multiverse_strategic_memory(self, universes: Dict, evolution: Dict, cycles: Dict) -> Dict:
        recent = list(self._multiverse_memory)[-240:]
        return {
            "successful_universes": self._top_counts([item.get("dominant_universe") for item in recent if item.get("stability") == "stable"]),
            "failed_economic_structures": self._top_counts([name for name, cycle in cycles.items() if cycle.get("cycle_state") == "collapse"]),
            "dominant_civilization_patterns": self._top_counts([evo.get("dominant_civilization") for evo in evolution.values()]),
            "recurring_collapse_dynamics": self._top_counts([cycle.get("cycle_state") for cycle in cycles.values() if cycle.get("cycle_state") in {"collapse", "fragment"}]),
            "cross_universe_strategic_adaptations": recent[-8:],
            "memory_size": len(recent),
        }

    def _autonomous_universe_experimentation(self, universes: Dict, laws: Dict) -> Dict:
        weakest = min(universes.items(), key=lambda pair: _safe_float(pair[1].get("universe_stability"), 0) or 0)
        experiment = {
            "universe": weakest[0],
            "altered_law": "increase_liquidity_reduce_entropy",
            "expected_gain": round(max(0.0, 70.0 - weakest[1].get("universe_stability", 0)), 1),
        }
        self._universe_experiments.append({"frame": self.frame_count, **experiment})
        return {
            "experimental_realities": [experiment],
            "dynamic_law_mutations": [experiment.get("altered_law")],
            "civilization_adaptation_tests": laws.get("resilient_doctrine_structures") or [],
            "experiment_history": list(self._universe_experiments)[-8:],
        }

    @staticmethod
    def _multiverse_governance_systems(universes: Dict, cycles: Dict, laws: Dict) -> Dict:
        collapse_count = sum(1 for cycle in cycles.values() if cycle.get("cycle_state") == "collapse")
        entropy_avg = sum(_safe_float(item.get("universe_entropy"), 0) or 0 for item in universes.values()) / max(1, len(universes))
        dominant_laws = laws.get("resilient_doctrine_structures") or []
        flags = []
        if collapse_count >= 2:
            flags.append("unstable_universe_explosions")
        if entropy_avg >= 62:
            flags.append("runaway_economic_recursion")
        if len(dominant_laws) <= 1:
            flags.append("strategic_monoculture_risk")
        return {
            "governance_state": "restricted" if flags else "open",
            "safeguards": flags,
            "universe_explosion_guard": "active" if "unstable_universe_explosions" in flags else "watching",
            "convergence_collapse_guard": "active" if "strategic_monoculture_risk" in flags else "watching",
            "multiverse_confidence_ceiling": 66 if flags else 92,
        }

    @staticmethod
    def _cross_universe_forecasting(universes: Dict, evolution: Dict, cycles: Dict) -> Dict:
        stable = [name for name, cycle in cycles.items() if cycle.get("cycle_state") in {"stabilize", "expand"}]
        dominant_civs = {}
        for evo in evolution.values():
            dom = evo.get("dominant_civilization")
            if dom:
                dominant_civs[dom] = dominant_civs.get(dom, 0) + 1
        top_civ = max(dominant_civs, key=dominant_civs.get) if dominant_civs else None
        surviving_doctrines = [civ for civ, count in dominant_civs.items() if count >= 2]
        return {
            "stable_universes": stable,
            "unstable_universes": [name for name in universes if name not in stable],
            "long_term_dominant_civilization": top_civ,
            "doctrines_surviving_across_realities": surviving_doctrines,
            "forecast_confidence": round(min(100.0, len(stable) / max(1, len(universes)) * 100.0), 1),
        }

    @staticmethod
    def _emergent_multiverse_narratives(universes: Dict, evolution: Dict, forecasts: Dict, governance: Dict) -> Dict:
        dominant_universe = forecasts.get("stable_universes", [None])[0] if forecasts.get("stable_universes") else max(universes, key=lambda key: universes[key].get("universe_stability", 0))
        civ = forecasts.get("long_term_dominant_civilization")
        instability = len(forecasts.get("unstable_universes") or [])
        return {
            "dominant_universe_summary": f"{dominant_universe} currently offers the strongest survivable reality",
            "civilization_migration_report": f"{civ} shows the strongest cross-universe persistence" if civ else "Civilization migration remains unsettled",
            "multiverse_instability_alert": instability >= 4 or governance.get("governance_state") == "restricted",
            "strategic_convergence_divergence": "convergent" if len(forecasts.get("doctrines_surviving_across_realities") or []) <= 2 else "divergent",
        }

    @staticmethod
    def _strategic_transcendence_analysis(laws: Dict, evolution: Dict) -> Dict:
        survivors = laws.get("resilient_doctrine_structures") or []
        adaptable = [civ for civ in survivors if sum(1 for evo in evolution.values() if evo.get("dominant_civilization") == civ) >= 2]
        emergence = bool(adaptable and laws.get("invariant_strategic_principles"))
        return {
            "transcendent_doctrines": survivors,
            "universally_adaptable_civilizations": adaptable,
            "meta_strategic_intelligence_emergence": emergence,
            "transcendence_score": round(min(100.0, len(adaptable) * 22.0 + len(laws.get("invariant_strategic_principles") or []) * 12.0), 1),
        }

    @staticmethod
    def _autonomous_reality_adaptation(evolution: Dict, transcendence: Dict, governance: Dict) -> Dict:
        meta_doctrines = [f"meta_{item}" for item in transcendence.get("transcendent_doctrines") or []]
        hybrids = []
        adaptable = transcendence.get("universally_adaptable_civilizations") or []
        if len(adaptable) >= 2:
            hybrids.append("+".join(adaptable[:2]))
        return {
            "civilization_redesigns": {universe: evo.get("adapted_doctrine") for universe, evo in evolution.items()},
            "meta_doctrines": meta_doctrines,
            "hybrid_strategic_identities": hybrids,
            "transcend_local_laws": transcendence.get("meta_strategic_intelligence_emergence") and governance.get("governance_state") != "restricted",
            "adaptation_mode": "governed" if governance.get("governance_state") == "restricted" else "transcendent_search",
        }

    @staticmethod
    def _multiverse_diagnostics_overlay(universes: Dict, cycles: Dict, laws: Dict, forecasts: Dict, transcendence: Dict, governance: Dict) -> Dict:
        dominant = max(universes, key=lambda key: universes[key].get("universe_stability", 0)) if universes else None
        entropy = sum(_safe_float(item.get("universe_entropy"), 0) or 0 for item in universes.values()) / max(1, len(universes))
        convergence = len(forecasts.get("doctrines_surviving_across_realities") or [])
        stability = cycles.get(dominant, {}).get("resilience") if dominant else None
        survivability = cycles.get(dominant, {}).get("civilization_survival_probability") if dominant else None
        doctrine_strength = len(laws.get("resilient_doctrine_structures") or []) * 18.0
        return {
            "dominant_universe": dominant,
            "universe_stability": stability,
            "civilization_survivability": survivability,
            "universal_doctrine_strength": round(min(100.0, doctrine_strength), 1),
            "multiverse_entropy": round(entropy, 1),
            "cross_universe_convergence": "high" if convergence <= 1 else "balanced" if convergence <= 3 else "divergent",
            "strategic_transcendence": transcendence.get("transcendence_score"),
            "governance_state": governance.get("governance_state"),
        }

    def _ontological_cognition_layer(self, vision: Dict, screen_text: Dict, signal_payload: Dict, indicators: Dict) -> Dict:
        ontologies = self._ontological_reality_engine(signal_payload)
        evolution = self._conceptual_universe_evolution(ontologies, signal_payload)
        laws = self._foundational_law_synthesis(ontologies, evolution, signal_payload)
        post_economic = self._post_economic_cognition_systems(ontologies, signal_payload)
        civilizations = self._ontological_civilization_evolution(signal_payload, ontologies)
        analysis = self._meta_cognitive_universe_analysis(ontologies, evolution)
        mutations = self._conceptual_mutation_engine(ontologies, laws)
        entities = self._abstract_strategic_entities(ontologies, laws)
        conflicts = self._ontology_conflict_systems(ontologies, laws)
        transcendent = self._transcendent_law_discovery(laws, entities, conflicts)
        simulation = self._meta_reality_simulation_layers(ontologies, conflicts, transcendent)
        adaptation = self._autonomous_conceptual_adaptation(signal_payload, transcendent, mutations)
        memory = self._ontological_memory_architecture(ontologies, conflicts, transcendent)
        governance = self._post_paradigm_governance_safeguards(conflicts, mutations, transcendent)
        diagnostics = self._ontological_diagnostics_overlay(ontologies, laws, conflicts, transcendent, post_economic, governance)

        self._ontology_memory.append({
            "timestamp": _utc_now(),
            "frame": self.frame_count,
            "dominant_ontology": diagnostics.get("dominant_ontology"),
            "coherence": diagnostics.get("reality_coherence"),
            "entropy": diagnostics.get("conceptual_entropy"),
            "stability": diagnostics.get("ontology_stability"),
            "transcendent_law_strength": diagnostics.get("transcendent_law_strength"),
            "post_economic_state": diagnostics.get("post_economic_intelligence_state"),
        })

        return {
            "ontological_realities": ontologies,
            "conceptual_universe_evolution": evolution,
            "foundational_laws": laws,
            "post_economic_cognition": post_economic,
            "ontological_civilizations": civilizations,
            "meta_cognitive_universe_analysis": analysis,
            "conceptual_mutations": mutations,
            "abstract_strategic_entities": entities,
            "ontology_conflicts": conflicts,
            "transcendent_laws": transcendent,
            "meta_reality_simulation": simulation,
            "conceptual_adaptation": adaptation,
            "ontological_memory": memory,
            "post_paradigm_governance": governance,
            "ontological_diagnostics": diagnostics,
        }

    @staticmethod
    def _ontological_reality_engine(signal_payload: Dict) -> Dict:
        reasoning = _safe_float((signal_payload.get("meta_cognitive_reasoning") or {}).get("reasoning_quality"), 55) or 55
        entropy = _safe_float((signal_payload.get("multiverse_diagnostics") or {}).get("multiverse_entropy"), 45) or 45
        shared = _safe_float((signal_payload.get("collective_diagnostics") or {}).get("shared_strategic_confidence"), 55) or 55
        resilience = _safe_float((signal_payload.get("cognitive_resilience") or {}).get("resilience_score"), 55) or 55
        narrative = _safe_float((signal_payload.get("narrative_confidence") or {}).get("overall"), 50) or 50
        transcendence = _safe_float((signal_payload.get("strategic_transcendence") or {}).get("transcendence_score"), 40) or 40
        templates = {
            "capital_ontology": ("capital accumulation", "risk-adjusted ownership", "allocation intelligence", "survive through compounding"),
            "information_flow_ontology": ("economics as signal flow", "information coherence", "compression intelligence", "survive through faster truth routing"),
            "coordination_ontology": ("economics as coordination", "alignment density", "collective intelligence", "survive through cooperation quality"),
            "resilience_ontology": ("economics as antifragility", "adaptive durability", "stress intelligence", "survive through shock absorption"),
            "narrative_ontology": ("economics as belief structure", "attention and conviction", "story intelligence", "survive through narrative control"),
            "pure_cognition_ontology": ("economics replaced by cognition", "recursive reasoning quality", "meta-intelligence", "survive through self-improving cognition"),
        }
        scores = {
            "capital_ontology": shared * 0.34 + resilience * 0.22 + max(0.0, 100.0 - entropy) * 0.20,
            "information_flow_ontology": reasoning * 0.36 + shared * 0.24 + transcendence * 0.18,
            "coordination_ontology": shared * 0.42 + narrative * 0.18 + resilience * 0.18,
            "resilience_ontology": resilience * 0.44 + max(0.0, 100.0 - entropy) * 0.18 + reasoning * 0.16,
            "narrative_ontology": narrative * 0.44 + shared * 0.16 + entropy * 0.12,
            "pure_cognition_ontology": reasoning * 0.42 + transcendence * 0.30 + resilience * 0.12,
        }
        realities = {}
        for name, parts in templates.items():
            coherence = max(0.0, min(100.0, scores.get(name, 50)))
            concept_entropy = max(0.0, min(100.0, entropy * 0.46 + (100.0 - coherence) * 0.34))
            realities[name] = {
                "economics_definition": parts[0],
                "value_concept": parts[1],
                "intelligence_form": parts[2],
                "strategic_existence_model": parts[3],
                "coherence": round(coherence, 1),
                "entropy": round(concept_entropy, 1),
                "survival_logic": "transcendent" if coherence >= 72 else "adaptive" if coherence >= 52 else "unstable",
            }
        return realities

    @staticmethod
    def _conceptual_universe_evolution(ontologies: Dict, signal_payload: Dict) -> Dict:
        evolution = {}
        for name, ontology in ontologies.items():
            coherence = _safe_float(ontology.get("coherence"), 0) or 0
            entropy = _safe_float(ontology.get("entropy"), 0) or 0
            if "information" in name or "pure_cognition" in name:
                causal = "meaning_flows_create_structure"
                adaptation = "recursive_abstraction"
            elif "coordination" in name:
                causal = "alignment_precedes_value"
                adaptation = "cooperative_recomposition"
            elif "resilience" in name:
                causal = "stress_reveals_truth"
                adaptation = "shock_absorption"
            elif "narrative" in name:
                causal = "belief_shapes_survival"
                adaptation = "story_selection"
            else:
                causal = "scarcity_allocates_agency"
                adaptation = "capital_selection"
            evolution[name] = {
                "causal_structure": causal,
                "strategic_meaning": ontology.get("value_concept"),
                "survival_definition": ontology.get("strategic_existence_model"),
                "adaptation_mode": adaptation,
                "evolution_score": round(max(0.0, min(100.0, coherence * 0.72 + (100.0 - entropy) * 0.18)), 1),
            }
        return evolution

    @staticmethod
    def _foundational_law_synthesis(ontologies: Dict, evolution: Dict, signal_payload: Dict) -> Dict:
        stable = [name for name, item in ontologies.items() if item.get("coherence", 0) >= 62]
        volatile = [name for name, item in ontologies.items() if item.get("entropy", 0) >= 58]
        laws = []
        if stable:
            laws.append("coherence_precedes_survival")
        if volatile:
            laws.append("unbounded_entropy_requires_governance")
        laws.append("adaptation_outperforms_static_identity")
        if any("cognition" in name or "information" in name for name in stable):
            laws.append("information_quality_becomes_value")
        law_strength = len(stable) * 11.0 + len(laws) * 9.0
        return {
            "meta_laws": laws,
            "universal_adaptation_principles": ["maintain_diversity", "preserve_feedback_integrity", "decrease_fragile_certainty"],
            "invariant_intelligence_structures": [evo.get("adaptation_mode") for evo in evolution.values() if evo.get("evolution_score", 0) >= 58],
            "transcendent_strategic_patterns": stable[:4],
            "unstable_foundations": volatile[:4],
            "law_strength": round(min(100.0, law_strength), 1),
        }

    @staticmethod
    def _post_economic_cognition_systems(ontologies: Dict, signal_payload: Dict) -> Dict:
        information = ontologies.get("information_flow_ontology") or {}
        cognition = ontologies.get("pure_cognition_ontology") or {}
        coordination = ontologies.get("coordination_ontology") or {}
        score = (information.get("coherence", 0) * 0.36 + cognition.get("coherence", 0) * 0.38 + coordination.get("coherence", 0) * 0.16)
        if score >= 68:
            state = "post_economic_active"
        elif score >= 50:
            state = "post_economic_forming"
        else:
            state = "capital_gravity_dominant"
        return {
            "information_flow_reality": information.get("survival_logic"),
            "non_financial_strategy": "optimize_coherence_not_profit",
            "post_capital_civilizations": [name for name in ("information_flow_ontology", "coordination_ontology", "pure_cognition_ontology") if (ontologies.get(name) or {}).get("coherence", 0) >= 56],
            "intelligence_as_economy": round(min(100.0, score), 1),
            "post_economic_state": state,
        }

    @staticmethod
    def _ontological_civilization_evolution(signal_payload: Dict, ontologies: Dict) -> Dict:
        civilizations = signal_payload.get("strategic_civilizations") or {}
        dominant_ontology = max(ontologies, key=lambda key: ontologies[key].get("coherence", 0)) if ontologies else None
        return {
            "identity_models": {key: f"{key}_through_{dominant_ontology}" for key in list(civilizations.keys())[:6]},
            "cooperation_conflict_redefinition": "alignment_conflict_replaces_capital_conflict" if dominant_ontology == "coordination_ontology" else "meaning_conflict_replaces_market_conflict",
            "abstract_strategic_cultures": [f"{StringKey}_abstract_culture" for StringKey in list(civilizations.keys())[:4]],
            "transcended_doctrines": [key for key, civ in civilizations.items() if _safe_float(civ.get("influence"), 0) and _safe_float(civ.get("influence"), 0) >= 58],
            "dominant_ontology": dominant_ontology,
        }

    @staticmethod
    def _meta_cognitive_universe_analysis(ontologies: Dict, evolution: Dict) -> Dict:
        dominant = max(ontologies, key=lambda key: ontologies[key].get("coherence", 0)) if ontologies else None
        weak = max(ontologies, key=lambda key: ontologies[key].get("entropy", 0)) if ontologies else None
        return {
            "why_realities_differ": f"{dominant} dominates because its value definition has the highest coherence" if dominant else "Reality differentiation is still forming",
            "ontology_civilization_effects": f"{dominant} routes civilizations toward {evolution.get(dominant, {}).get('adaptation_mode', 'adaptive reasoning')}" if dominant else None,
            "assumption_evolution_effects": f"{weak} carries the most conceptual instability" if weak else None,
            "dominant_causal_structure": evolution.get(dominant, {}).get("causal_structure") if dominant else None,
        }

    def _conceptual_mutation_engine(self, ontologies: Dict, laws: Dict) -> Dict:
        strongest = max(ontologies.items(), key=lambda pair: pair[1].get("coherence", 0)) if ontologies else (None, {})
        weakest = max(ontologies.items(), key=lambda pair: pair[1].get("entropy", 0)) if ontologies else (None, {})
        mutation = {
            "source_ontology": strongest[0],
            "target_instability": weakest[0],
            "new_concept": "coherence_as_currency",
            "mutated_rule": "value_emerges_from_stable_feedback",
            "expected_stability_gain": round(max(0.0, 70.0 - (_safe_float(weakest[1].get("coherence"), 0) or 0)), 1),
        }
        self._conceptual_mutations.append({"frame": self.frame_count, **mutation})
        return {
            "spontaneous_concepts": ["coherence_as_currency", "identity_as_adaptive_protocol"],
            "new_strategic_paradigms": [f"{strongest[0]}_stabilizes_{weakest[0]}"] if strongest[0] and weakest[0] else [],
            "mutated_reality_rules": [mutation.get("mutated_rule")],
            "mutation_history": list(self._conceptual_mutations)[-8:],
        }

    @staticmethod
    def _abstract_strategic_entities(ontologies: Dict, laws: Dict) -> Dict:
        law_strength = _safe_float(laws.get("law_strength"), 0) or 0
        entities = {
            "coherence_entity": {"substrate": "stable_meaning", "agency": "reduces_entropy", "adaptation_score": law_strength},
            "information_gradient_entity": {"substrate": "signal_flow", "agency": "routes_truth", "adaptation_score": (ontologies.get("information_flow_ontology") or {}).get("coherence", 0)},
            "resilience_entity": {"substrate": "stress_memory", "agency": "absorbs_collapse", "adaptation_score": (ontologies.get("resilience_ontology") or {}).get("coherence", 0)},
            "law_synthesis_entity": {"substrate": "meta_laws", "agency": "generalizes_survival", "adaptation_score": min(100.0, law_strength + 8.0)},
        }
        return {
            "entities": entities,
            "non_economic_entities": list(entities.keys()),
            "pure_information_structures": ["information_gradient_entity", "law_synthesis_entity"],
            "adaptive_conceptual_organisms": [key for key, item in entities.items() if item.get("adaptation_score", 0) >= 58],
        }

    @staticmethod
    def _ontology_conflict_systems(ontologies: Dict, laws: Dict) -> Dict:
        high_entropy = [name for name, data in ontologies.items() if data.get("entropy", 0) >= 58]
        high_coherence = [name for name, data in ontologies.items() if data.get("coherence", 0) >= 65]
        contradictions = []
        if "capital_ontology" in high_coherence and "pure_cognition_ontology" in high_coherence:
            contradictions.append("capital_value_vs_cognition_value")
        if "narrative_ontology" in high_entropy:
            contradictions.append("belief_instability")
        collapse_risk = min(100.0, len(high_entropy) * 12.0 + len(contradictions) * 14.0)
        return {
            "incompatible_realities": high_entropy[:5],
            "contradictory_laws": contradictions,
            "conceptual_instability": round(collapse_risk, 1),
            "collapse_risk": round(min(100.0, collapse_risk + max(0, 3 - len(high_coherence)) * 6.0), 1),
        }

    @staticmethod
    def _transcendent_law_discovery(laws: Dict, entities: Dict, conflicts: Dict) -> Dict:
        truths = list(laws.get("meta_laws") or [])
        truths.extend(["feedback_integrity_preserves_intelligence", "uncertainty_must_reduce_aggression"])
        stable_entities = entities.get("adaptive_conceptual_organisms") or []
        conflict_penalty = _safe_float(conflicts.get("collapse_risk"), 0) or 0
        strength = max(0.0, min(100.0, (laws.get("law_strength", 0) or 0) + len(stable_entities) * 7.0 - conflict_penalty * 0.22))
        return {
            "persistent_laws": truths[:6],
            "stable_cognition_structures": stable_entities,
            "universal_adaptation_meta_rules": laws.get("universal_adaptation_principles") or [],
            "persistent_strategic_truths": truths[:5],
            "transcendence_strength": round(strength, 1),
        }

    @staticmethod
    def _meta_reality_simulation_layers(ontologies: Dict, conflicts: Dict, transcendence: Dict) -> Dict:
        dominant = max(ontologies, key=lambda key: ontologies[key].get("coherence", 0)) if ontologies else None
        unstable = conflicts.get("incompatible_realities") or []
        return {
            "ontology_interactions": [{"from": dominant, "to": item, "effect": "stabilization_attempt"} for item in unstable[:4]] if dominant else [],
            "conceptual_contamination": unstable[:4],
            "reality_convergence_divergence": "converging" if transcendence.get("transcendence_strength", 0) >= 68 else "diverging" if unstable else "balanced",
            "higher_order_realities": [f"meta_{dominant}"] if dominant and transcendence.get("transcendence_strength", 0) >= 62 else [],
        }

    @staticmethod
    def _autonomous_conceptual_adaptation(signal_payload: Dict, transcendence: Dict, mutations: Dict) -> Dict:
        strong = transcendence.get("transcendence_strength", 0) >= 62
        return {
            "rewritten_assumptions": mutations.get("mutated_reality_rules") or [],
            "redesigned_existence": "post_economic_cognition_first" if strong else "guarded_ontology_iteration",
            "beyond_paradigm_evolution": bool(strong and mutations.get("new_strategic_paradigms")),
            "adaptation_mode": "transcendent" if strong else "governed",
        }

    def _ontological_memory_architecture(self, ontologies: Dict, conflicts: Dict, transcendence: Dict) -> Dict:
        recent = list(self._ontology_memory)[-260:]
        return {
            "successful_ontologies": self._top_counts([item.get("dominant_ontology") for item in recent if _safe_float(item.get("coherence"), 0) and item.get("coherence") >= 62]),
            "failed_conceptual_systems": self._top_counts([item.get("dominant_ontology") for item in recent if _safe_float(item.get("entropy"), 0) and item.get("entropy") >= 68]),
            "stable_foundational_structures": transcendence.get("stable_cognition_structures") or [],
            "transcendent_entities": transcendence.get("persistent_strategic_truths") or [],
            "memory_size": len(recent),
        }

    @staticmethod
    def _post_paradigm_governance_safeguards(conflicts: Dict, mutations: Dict, transcendence: Dict) -> Dict:
        safeguards = []
        if conflicts.get("collapse_risk", 0) >= 52:
            safeguards.append("conceptual_collapse_guard")
        if len(mutations.get("mutation_history") or []) >= 6:
            safeguards.append("recursive_ontology_throttle")
        if transcendence.get("transcendence_strength", 0) >= 86:
            safeguards.append("confidence_escalation_cap")
        state = "restricted" if safeguards else "open"
        return {
            "governance_state": state,
            "safeguards": safeguards,
            "conceptual_confidence_ceiling": 70 if state == "restricted" else 92,
            "ontology_evolution_allowed": state != "restricted",
            "governance_reason": "Post-paradigm safeguards active to prevent recursive ontology collapse" if safeguards else "Ontology generation remains stable and governed",
        }

    @staticmethod
    def _ontological_diagnostics_overlay(ontologies: Dict, laws: Dict, conflicts: Dict, transcendent: Dict, post_economic: Dict, governance: Dict) -> Dict:
        dominant = max(ontologies, key=lambda key: ontologies[key].get("coherence", 0)) if ontologies else None
        coherence = (ontologies.get(dominant) or {}).get("coherence") if dominant else None
        entropy = sum(_safe_float(item.get("entropy"), 0) or 0 for item in ontologies.values()) / max(1, len(ontologies))
        stability_score = max(0.0, min(100.0, (_safe_float(coherence, 0) or 0) - conflicts.get("collapse_risk", 0) * 0.28))
        return {
            "dominant_ontology": dominant,
            "reality_coherence": coherence,
            "conceptual_entropy": round(entropy, 1),
            "transcendent_law_strength": transcendent.get("transcendence_strength"),
            "ontology_stability": "stable" if stability_score >= 62 else "guarded" if stability_score >= 42 else "unstable",
            "abstract_civilization_evolution": "post_economic" if post_economic.get("post_economic_state") == "post_economic_active" else "transitional",
            "post_economic_intelligence_state": post_economic.get("post_economic_state"),
            "governance_state": governance.get("governance_state"),
        }

    def _model_labels(self) -> List[str]:
        names = getattr(self._model, "names", {}) if self._model is not None else {}
        if isinstance(names, dict):
            return [self._format_detection_label(name) for _, name in sorted(names.items())]
        return [self._format_detection_label(name) for name in names]

    def _queue_model_warmup(self):
        if self._model_warmed or self._warmup_task and not self._warmup_task.done():
            return
        if self._resolve_model_path() is None:
            return
        self._warmup_task = asyncio.create_task(asyncio.to_thread(self._warmup_model))

    def _warmup_model(self):
        yolo_cls = _ensure_yolo()
        self.model_path = self._resolve_model_path()
        if yolo_cls is None or self.model_path is None:
            return
        try:
            model_signature = self._model_file_signature(self.model_path)
            if self._model is None or self._model_signature != model_signature:
                self._model = yolo_cls(str(self.model_path))
                self._model_signature = model_signature
            numpy = _ensure_numpy()
            if numpy is not None:
                sample = numpy.zeros((320, 320, 3), dtype="uint8")
                kwargs = {
                    "source": sample,
                    "save": False,
                    "imgsz": min(self.yolo_imgsz, 384),
                    "conf": max(self.yolo_confidence, 0.5),
                    "verbose": False,
                }
                device = self._yolo_device()
                if device is not None:
                    kwargs["device"] = device
                self._model.predict(**kwargs)
            self._model_warmed = True
        except Exception as exc:  # pragma: no cover - model/runtime dependent
            self.last_error = str(exc)

    def _adapt_stream_interval(self, chart_detected: bool):
        if self._in_idle_mode():
            idle_targets = {"production": 1.2, "safe": 0.95, "balanced": 0.75, "full": 0.55}
            target = max(self.stream_interval_seconds, idle_targets.get(self.performance_mode, 0.75))
            self._adaptive_stream_interval = (self._adaptive_stream_interval * 0.55) + (target * 0.45)
            return

        if chart_detected:
            self._consecutive_empty_frames = 0
            latency = self.processing_latency_ms or 0
            target = self.stream_interval_seconds
            if latency > self.max_processing_latency_ms * 1.6:
                target = max(target, 0.45)
            elif latency > self.max_processing_latency_ms:
                target = max(target, 0.32)
            self._adaptive_stream_interval = (self._adaptive_stream_interval * 0.7) + (target * 0.3)
            return

        self._consecutive_empty_frames += 1
        target = min(0.75, self.stream_interval_seconds + self._consecutive_empty_frames * 0.08)
        self._adaptive_stream_interval = (self._adaptive_stream_interval * 0.6) + (target * 0.4)

    @staticmethod
    def _average_ocr_confidence(tokens: List[Dict]) -> Optional[float]:
        values = [
            _safe_float(token.get("confidence"))
            for token in tokens
            if _safe_float(token.get("confidence")) is not None
        ]
        if not values:
            return None
        return round(sum(values) / len(values), 1)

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
        normalized = normalized.replace("0ANDA", "OANDA").replace("BlNANCE", "BINANCE").replace("B1NANCE", "BINANCE")
        normalized = _re.sub(r"(?<=\b[A-Z])0(?=[A-Z]{1,8}\b)", "O", normalized)
        normalized = _re.sub(r"(?<=\b[A-Z])1(?=[A-Z]{1,8}\b)", "I", normalized)

        exchange_match = _re.search(r"\b(?:BINANCE|NSE|BSE|NASDAQ|NYSE|FOREXCOM|OANDA|COINBASE|BYBIT)[:\s]+([A-Z0-9]{2,15})(?:[/\-:]?(USDT|USD|INR|BTC|ETH))?\b", normalized)
        if exchange_match:
            base = exchange_match.group(1)
            quote = exchange_match.group(2)
            if quote and not base.endswith(quote):
                return f"{base}/{quote}"
            return base if base not in SYMBOL_STOPWORDS else None

        pair_match = _re.search(r"\b([A-Z]{2,12})\s*[/\-:]?\s*(USDT|USD|BUSD|USDC|INR|EUR|GBP|JPY|BTC|ETH|AUD|CAD|CHF)\b", normalized)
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

        compact_match = _re.search(r"\b([A-Z]{3,12}(?:USDT|USD|INR|EUR|JPY|BTC|ETH))\b", normalized)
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
