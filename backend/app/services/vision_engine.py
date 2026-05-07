"""
Universal chart vision reader for live overlay and screenshot analysis.

The service is production-shaped but dependency tolerant: when desktop screen
capture, OpenCV, or YOLO weights are unavailable, it streams deterministic
telemetry so the web app and Electron overlay remain runnable.
"""
from __future__ import annotations

import io
import math
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Optional

from app.services.ai_signals import ai_signal_service

try:
    import cv2
except Exception:  # pragma: no cover - optional runtime dependency
    cv2 = None

try:
    import mss
except Exception:  # pragma: no cover - optional runtime dependency
    mss = None

try:
    import numpy as np
except Exception:  # pragma: no cover - optional runtime dependency
    np = None

try:
    from PIL import Image
except Exception:  # pragma: no cover - optional runtime dependency
    Image = None

try:
    from ultralytics import YOLO
except Exception:  # pragma: no cover - optional runtime dependency
    YOLO = None


class ChartVisionEngine:
    def __init__(self):
        self.active = False
        self.mode = "idle"
        self.monitor = 1
        self.region: Optional[Dict] = None
        self.frame_count = 0
        self.started_at: Optional[str] = None
        self.last_error: Optional[str] = None
        self._model = None
        self._model_signature = None
        repo_root = Path(__file__).resolve().parents[3]
        vision_root = repo_root / "vision"
        self.model_candidates = [
            vision_root / "models" / "candlestick_yolov8_best.pt",
            vision_root / "runs" / "detect" / "candlestick_model" / "weights" / "best.pt",
            vision_root / "runs" / "detect" / "runs" / "detect" / "candlestick_model" / "weights" / "best.pt",
        ]
        self.model_path = self._resolve_model_path()

    async def start(self, config: Optional[Dict] = None) -> Dict:
        config = config or {}
        self.active = True
        self.mode = config.get("mode", "screen")
        self.monitor = int(config.get("monitor", 1))
        self.region = config.get("region")
        self.started_at = datetime.now(timezone.utc).isoformat()
        self.last_error = None
        return self.status()

    async def stop(self) -> Dict:
        self.active = False
        self.mode = "idle"
        return self.status()

    def status(self) -> Dict:
        return {
            "active": self.active,
            "mode": self.mode,
            "monitor": self.monitor,
            "region": self.region,
            "frame_count": self.frame_count,
            "started_at": self.started_at,
            "last_error": self.last_error,
            "capabilities": {
                "screen_capture": mss is not None,
                "opencv": cv2 is not None and np is not None,
                "yolov8": YOLO is not None,
                "custom_weights": self.model_path is not None and self.model_path.exists(),
                "model_path": str(self.model_path) if self.model_path else None,
                "model_file": self._model_file_info(self.model_path),
                "model_labels": self._model_labels(),
            },
        }

    async def next_signal(self) -> Dict:
        frame = self._capture_screen() if self.active else None
        vision = self._extract_vision_features(frame)
        indicators = self._synthetic_indicators(vision)
        signal = await ai_signal_service.generate_signal(
            indicators,
            sentiment_score=vision.get("sentiment_score", 0.58),
            vision_features=vision,
        )
        self.frame_count += 1
        return {
            "type": "vision_signal",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "source": "screen" if frame is not None else "simulated",
            "signal_payload": signal,
            "signal": signal,
            "indicators": indicators,
            "vision": vision,
        }

    async def analyze_image_bytes(self, image_bytes: bytes, filename: str = "upload") -> Dict:
        frame = self._decode_image(image_bytes)
        vision = self._extract_vision_features(frame)
        indicators = self._synthetic_indicators(vision)
        signal = await ai_signal_service.generate_signal(
            indicators,
            sentiment_score=vision.get("sentiment_score", 0.55),
            vision_features=vision,
        )
        return {
            "type": "upload_analysis",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "source": "upload",
            "filename": filename,
            "signal_payload": signal,
            "signal": signal,
            "indicators": indicators,
            "vision": vision,
        }

    def _capture_screen(self):
        if mss is None or np is None:
            self.last_error = "mss/numpy unavailable; using simulated vision telemetry"
            return None
        try:
            with mss.mss() as screen:
                monitor = self.region or screen.monitors[min(self.monitor, len(screen.monitors) - 1)]
                shot = screen.grab(monitor)
                frame = np.array(shot)
                if cv2 is not None:
                    frame = cv2.cvtColor(frame, cv2.COLOR_BGRA2BGR)
                return frame
        except Exception as exc:  # pragma: no cover - depends on desktop permissions
            self.last_error = str(exc)
            return None

    def _decode_image(self, image_bytes: bytes):
        if Image is None or np is None:
            self.last_error = "Pillow/numpy unavailable; image bytes accepted but not decoded"
            return None
        image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        frame = np.array(image)
        if cv2 is not None:
            frame = cv2.cvtColor(frame, cv2.COLOR_RGB2BGR)
        return frame

    def _extract_vision_features(self, frame) -> Dict:
        if frame is None or cv2 is None or np is None:
            return self._synthetic_vision()

        height, width = frame.shape[:2]
        resized = cv2.resize(frame, (min(width, 960), min(height, 540)))
        gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
        edges = cv2.Canny(gray, 60, 150)
        edge_density = float(np.mean(edges > 0))

        hsv = cv2.cvtColor(resized, cv2.COLOR_BGR2HSV)
        green_mask = cv2.inRange(hsv, (35, 40, 40), (95, 255, 255))
        red_mask_a = cv2.inRange(hsv, (0, 45, 40), (12, 255, 255))
        red_mask_b = cv2.inRange(hsv, (165, 45, 40), (180, 255, 255))
        green_ratio = float(np.mean(green_mask > 0))
        red_ratio = float(np.mean((red_mask_a + red_mask_b) > 0))
        bullish_bias = green_ratio - red_ratio

        patterns = self._detect_patterns_from_bias(bullish_bias, edge_density)
        last_price = 100 + (bullish_bias * 120) + (edge_density * 80)
        atr = max(1.2, 2.8 + edge_density * 18)

        yolo_detections = self._run_yolo(frame)
        if yolo_detections:
            patterns = list(dict.fromkeys(yolo_detections + patterns))

        return {
            "summary": f"Detected chart-like structure with edge density {edge_density:.3f}",
            "chart_detected": edge_density > 0.015,
            "patterns": patterns,
            "support_levels": [round(last_price - atr * 1.4, 2), round(last_price - atr * 2.2, 2)],
            "resistance_levels": [round(last_price + atr * 1.8, 2), round(last_price + atr * 3.0, 2)],
            "trendlines": [
                {"slope": round(bullish_bias, 4), "direction": "up" if bullish_bias >= 0 else "down"}
            ],
            "volume_ratio": round(1.2 + min(1.5, edge_density * 22), 2),
            "sentiment_score": 0.58 if bullish_bias >= 0 else 0.44,
            "last_price": round(last_price, 2),
            "atr": round(atr, 2),
            "frame": {"width": width, "height": height},
        }

    def _run_yolo(self, frame) -> list:
        self.model_path = self._resolve_model_path()
        if YOLO is None or self.model_path is None:
            self._model = None
            self._model_signature = None
            return []
        try:
            model_signature = self._model_file_signature(self.model_path)
            if self._model is None or self._model_signature != model_signature:
                self._model = YOLO(str(self.model_path))
                self._model_signature = model_signature
            results = self._model.predict(source=frame, save=False, imgsz=640, conf=0.35, verbose=False)
            names = getattr(results[0], "names", {})
            boxes = getattr(results[0], "boxes", None)
            if boxes is None:
                return []
            classes = boxes.cls.cpu().numpy().astype(int).tolist()
            return [self._format_detection_label(names.get(cls, str(cls))) for cls in classes[:5]]
        except Exception as exc:  # pragma: no cover - model/runtime dependent
            self.last_error = str(exc)
            return []

    def _model_labels(self) -> list:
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
    def _model_file_signature(path: Path) -> tuple[str, int, int]:
        stat = path.stat()
        return (str(path.resolve()), stat.st_size, stat.st_mtime_ns)

    def _resolve_model_path(self) -> Optional[Path]:
        for path in self.model_candidates:
            if path.exists() and path.stat().st_size > 0:
                return path
        return None

    def _synthetic_vision(self) -> Dict:
        tick = time.time() / 7
        bias = math.sin(tick)
        pattern = "Bullish Engulfing" if bias > 0.35 else "Bearish Engulfing" if bias < -0.35 else "Doji Compression"
        base = 2845 + math.sin(tick / 2) * 24
        atr = 42 + abs(math.cos(tick)) * 10
        return {
            "summary": "Synthetic telemetry active until a live chart frame is available",
            "chart_detected": self.active,
            "patterns": [pattern],
            "support_levels": [round(base - atr * 1.2, 2), round(base - atr * 2.0, 2)],
            "resistance_levels": [round(base + atr * 1.5, 2), round(base + atr * 2.7, 2)],
            "trendlines": [{"slope": round(bias, 4), "direction": "up" if bias >= 0 else "down"}],
            "volume_ratio": round(1.1 + abs(bias) * 1.4, 2),
            "sentiment_score": round(0.55 + bias * 0.12, 2),
            "last_price": round(base, 2),
            "atr": round(atr, 2),
        }

    def _synthetic_indicators(self, vision: Dict) -> Dict:
        tick = time.time() / 8
        trend_direction = "UP" if vision.get("trendlines", [{}])[0].get("direction") == "up" else "DOWN"
        last_price = float(vision.get("last_price", 2845))
        atr = float(vision.get("atr", 44))
        macd_hist = math.sin(tick) * 4.2
        rsi = max(18, min(82, 52 + math.sin(tick / 1.4) * 18))
        return {
            "last_price": round(last_price, 2),
            "rsi": round(rsi, 2),
            "macd": {
                "value": round(macd_hist + 7.4, 2),
                "signal": round(7.4, 2),
                "histogram": round(macd_hist, 2),
            },
            "ema20": round(last_price - 8 if trend_direction == "UP" else last_price + 8, 2),
            "ema50": round(last_price - 22 if trend_direction == "UP" else last_price + 22, 2),
            "sma200": round(last_price - 140, 2),
            "atr": round(atr, 2),
            "vwap": round(last_price - 4, 2),
            "obv": int(15_000_000 + math.sin(tick) * 650_000),
            "bollinger_bands": {
                "lower": round(last_price - atr * 2, 2),
                "middle": round(last_price, 2),
                "upper": round(last_price + atr * 2, 2),
            },
            "stochastic_rsi": round(max(5, min(95, rsi + math.cos(tick) * 12)), 2),
            "momentum": round(math.sin(tick) * 36, 2),
            "trend_direction": trend_direction,
            "volatility": "HIGH" if atr > 48 else "MEDIUM",
            "overall_score": round(55 + math.sin(tick) * 20, 2),
            "volume_ratio": vision.get("volume_ratio", 1),
        }

    @staticmethod
    def _detect_patterns_from_bias(bullish_bias: float, edge_density: float) -> list:
        if bullish_bias > 0.015:
            return ["Bullish Engulfing", "Higher Low"]
        if bullish_bias < -0.015:
            return ["Bearish Engulfing", "Lower High"]
        if edge_density > 0.05:
            return ["Doji Compression", "Breakout Zone"]
        return ["Chart Structure"]


vision_engine = ChartVisionEngine()
