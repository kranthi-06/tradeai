#!/usr/bin/env python3
"""
NeuroTrade desktop runtime stress harness.

This is validation tooling, not product logic. It samples backend/vision health,
opens WebSocket clients, and optionally drives runtime profiles to expose memory
growth, queue pressure, stale frames, inference drift, and recovery behavior.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import math
import statistics
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

try:
    import websockets
except Exception:  # pragma: no cover - depends on local validation env
    websockets = None


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def number(value: Any) -> Optional[float]:
    try:
        parsed = float(value)
        if math.isfinite(parsed):
            return parsed
    except (TypeError, ValueError):
        pass
    return None


def timestamp_seconds(value: Any) -> Optional[float]:
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00")).timestamp()
    except Exception:
        return None


class ApiClient:
    def __init__(self, base_url: str, timeout: float = 10.0):
        self.base = base_url.rstrip("/")
        self.timeout = timeout

    def url(self, path: str) -> str:
        normalized = path if path.startswith("/") else f"/{path}"
        if normalized.startswith("/api/"):
            return f"{self.base}{normalized}"
        return f"{self.base}/api/v1{normalized}"

    def get(self, path: str) -> Optional[Dict[str, Any]]:
        try:
            with urllib.request.urlopen(self.url(path), timeout=self.timeout) as response:
                return json.loads(response.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
            return None

    def post(self, path: str, payload: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        body = json.dumps(payload).encode("utf-8")
        request = urllib.request.Request(
            self.url(path),
            data=body,
            method="POST",
            headers={"Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:
                return json.loads(response.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
            return None


@dataclass
class WsStats:
    connected: int = 0
    received: int = 0
    dropped_or_errors: int = 0
    reconnects: int = 0
    latency_ms: List[float] = field(default_factory=list)


def flatten_sample(status: Optional[Dict[str, Any]], vision: Optional[Dict[str, Any]], ws: WsStats) -> Dict[str, Any]:
    vision = vision or {}
    status = status or {}
    websocket = status.get("websocket") or {}
    process = status.get("process") or {}
    memory = vision.get("memory") or {}
    return {
        "timestamp": utc_now(),
        "backend_alive": bool(status),
        "vision_active": bool(vision.get("active")),
        "vision_streaming": bool(vision.get("streaming")),
        "performance_mode": vision.get("performance_mode"),
        "idle_mode": vision.get("idle_mode"),
        "capture_fps": number(vision.get("capture_fps")),
        "processing_latency_ms": number(vision.get("processing_latency_ms")),
        "capture_latency_ms": number(vision.get("capture_latency_ms")),
        "ocr_latency_ms": number(vision.get("ocr_latency_ms")),
        "yolo_latency_ms": number(vision.get("yolo_latency_ms")),
        "adaptive_interval_ms": number(vision.get("adaptive_interval_ms")),
        "dropped_frame_count": number(vision.get("dropped_frame_count")),
        "skipped_frame_count": number(vision.get("skipped_frame_count")),
        "inactive_frame_count": number(vision.get("inactive_frame_count")),
        "inference_timeout_count": number(vision.get("inference_timeout_count")),
        "frame_activity_score": number(vision.get("frame_activity_score")),
        "frame_count": number(vision.get("frame_count")),
        "capture_count": number(vision.get("capture_count")),
        "chart_detected": bool(vision.get("chart_detected")),
        "source_kind": vision.get("source_kind"),
        "monitor_source": vision.get("monitor_source"),
        "memory_signals": number(memory.get("signals")),
        "memory_market": number(memory.get("market_memory")),
        "memory_multiverse": number(memory.get("multiverse_memory")),
        "server_ws_connections": number(websocket.get("connections")),
        "server_ws_messages_sent": number(websocket.get("messages_sent")),
        "server_ws_messages_dropped": number(websocket.get("messages_dropped")),
        "server_ws_slow_sends": number(websocket.get("slow_sends")),
        "backend_pid": process.get("pid"),
        "backend_uptime_seconds": number(process.get("uptime_seconds")),
        "backend_cpu_time_seconds": number(process.get("cpu_time_seconds")),
        "backend_memory_rss_mb": number(process.get("memory_rss_mb")),
        "backend_memory_private_mb": number(process.get("memory_private_mb")),
        "client_ws_connected": ws.connected,
        "client_ws_received": ws.received,
        "client_ws_errors": ws.dropped_or_errors,
        "client_ws_reconnects": ws.reconnects,
        "client_ws_latency_ms": statistics.fmean(ws.latency_ms[-100:]) if ws.latency_ms else None,
    }


async def websocket_client(base_url: str, channel: str, duration_s: float, ping_hz: float, stats: WsStats):
    if websockets is None:
        stats.dropped_or_errors += 1
        return

    ws_url = base_url.replace("http://", "ws://").replace("https://", "wss://").rstrip("/")
    ws_url = f"{ws_url}/ws/{channel}"
    deadline = time.monotonic() + duration_s
    ping_interval = 1.0 / max(0.1, ping_hz)

    while time.monotonic() < deadline:
        try:
            async with websockets.connect(ws_url, ping_interval=None, close_timeout=2) as websocket:
                stats.connected += 1
                await websocket.send(json.dumps({"type": "subscribe", "channel": channel}))
                next_ping = time.monotonic()
                while time.monotonic() < deadline:
                    if time.monotonic() >= next_ping:
                        await websocket.send(json.dumps({"type": "ping", "sent_at": utc_now()}))
                        next_ping += ping_interval
                    try:
                        raw = await asyncio.wait_for(websocket.recv(), timeout=0.25)
                    except asyncio.TimeoutError:
                        continue
                    stats.received += 1
                    try:
                        payload = json.loads(raw)
                        sent_at = payload.get("sent_at") or payload.get("timestamp")
                        if sent_at:
                            sent_ts = datetime.fromisoformat(sent_at.replace("Z", "+00:00")).timestamp()
                            stats.latency_ms.append(max(0.0, (time.time() - sent_ts) * 1000))
                    except Exception:
                        stats.dropped_or_errors += 1
        except Exception:
            stats.reconnects += 1
            stats.dropped_or_errors += 1
            await asyncio.sleep(0.5)


async def sampler(client: ApiClient, sample_sec: float, duration_s: float, output_jsonl: Path, stats: WsStats):
    deadline = time.monotonic() + duration_s
    output_jsonl.parent.mkdir(parents=True, exist_ok=True)
    with output_jsonl.open("w", encoding="utf-8") as handle:
        while time.monotonic() < deadline:
            status, vision = await asyncio.gather(
                asyncio.to_thread(client.get, "/status"),
                asyncio.to_thread(client.get, "/vision/status"),
            )
            sample = flatten_sample(status, vision, stats)
            handle.write(json.dumps(sample, ensure_ascii=True) + "\n")
            handle.flush()
            await asyncio.sleep(sample_sec)


async def drive_rapid_switch(client: ApiClient, duration_s: float):
    deadline = time.monotonic() + duration_s
    monitors = [1, 2, 1, 3]
    modes = ["balanced", "safe", "production", "balanced"]
    index = 0
    while time.monotonic() < deadline:
        payload = {
            "mode": "active_window",
            "monitor": monitors[index % len(monitors)],
            "stream_interval_seconds": 0.18,
            "ocr_interval_frames": 3,
            "yolo_interval_frames": 4,
            "performance_mode": modes[index % len(modes)],
            "adaptive_frame_skip": True,
            "idle_mode_enabled": True,
            "strategy_mode": "scalping",
        }
        await asyncio.to_thread(client.post, "/vision/start", payload)
        index += 1
        await asyncio.sleep(2.0)


async def drive_low_end_mode(client: ApiClient, duration_s: float):
    deadline = time.monotonic() + duration_s
    modes = ["production", "safe"]
    index = 0
    while time.monotonic() < deadline:
        await asyncio.to_thread(
            client.post,
            "/vision/config",
            {
                "performance_mode": modes[index % len(modes)],
                "adaptive_frame_skip": True,
                "idle_mode_enabled": True,
                "max_processing_latency_ms": 240,
            },
        )
        index += 1
        await asyncio.sleep(20.0)


async def drive_volatility(client: ApiClient, duration_s: float):
    await asyncio.to_thread(
        client.post,
        "/vision/config",
        {
            "performance_mode": "full",
            "adaptive_frame_skip": True,
            "idle_mode_enabled": False,
            "stream_interval_seconds": 0.16,
            "ocr_interval_frames": 2,
            "yolo_interval_frames": 3,
        },
    )
    await asyncio.sleep(duration_s)


def percentile(values: List[float], pct: float) -> Optional[float]:
    clean = sorted(value for value in values if value is not None and math.isfinite(value))
    if not clean:
        return None
    index = min(len(clean) - 1, max(0, int(round((pct / 100.0) * (len(clean) - 1)))))
    return clean[index]


def summarize(samples_path: Path, summary_path: Path, scenario: str):
    samples = [json.loads(line) for line in samples_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    numeric_keys = [
        "capture_fps",
        "processing_latency_ms",
        "capture_latency_ms",
        "ocr_latency_ms",
        "yolo_latency_ms",
        "adaptive_interval_ms",
        "backend_memory_rss_mb",
        "backend_memory_private_mb",
        "client_ws_latency_ms",
    ]
    series = {
        key: [value for value in (sample.get(key) for sample in samples) if isinstance(value, (int, float))]
        for key in numeric_keys
    }
    backend_cpu_percent = []
    for previous, current in zip(samples, samples[1:]):
        previous_ts = timestamp_seconds(previous.get("timestamp"))
        current_ts = timestamp_seconds(current.get("timestamp"))
        previous_cpu = previous.get("backend_cpu_time_seconds")
        current_cpu = current.get("backend_cpu_time_seconds")
        if (
            previous_ts is None
            or current_ts is None
            or not isinstance(previous_cpu, (int, float))
            or not isinstance(current_cpu, (int, float))
        ):
            continue
        elapsed = current_ts - previous_ts
        if elapsed > 0:
            backend_cpu_percent.append(max(0.0, ((current_cpu - previous_cpu) / elapsed) * 100.0))
    series["backend_cpu_percent"] = backend_cpu_percent
    first = samples[0] if samples else {}
    last = samples[-1] if samples else {}
    dropped_delta = (last.get("dropped_frame_count") or 0) - (first.get("dropped_frame_count") or 0)
    skipped_delta = (last.get("skipped_frame_count") or 0) - (first.get("skipped_frame_count") or 0)
    timeout_delta = (last.get("inference_timeout_count") or 0) - (first.get("inference_timeout_count") or 0)
    server_ws_drop_delta = (last.get("server_ws_messages_dropped") or 0) - (first.get("server_ws_messages_dropped") or 0)
    backend_memory_growth = None
    if isinstance(first.get("backend_memory_rss_mb"), (int, float)) and isinstance(last.get("backend_memory_rss_mb"), (int, float)):
        backend_memory_growth = last["backend_memory_rss_mb"] - first["backend_memory_rss_mb"]
    backend_down_samples = sum(1 for sample in samples if not sample.get("backend_alive"))

    lines = [
        "# Runtime Stress Summary",
        "",
        f"- Scenario: `{scenario}`",
        f"- Samples: `{len(samples)}`",
        f"- Started: `{first.get('timestamp', '-')}`",
        f"- Ended: `{last.get('timestamp', '-')}`",
        f"- Backend down samples: `{backend_down_samples}`",
        f"- Dropped frame delta: `{dropped_delta}`",
        f"- Skipped frame delta: `{skipped_delta}`",
        f"- Inference timeout delta: `{timeout_delta}`",
        f"- Server WS dropped delta: `{server_ws_drop_delta}`",
        f"- Backend RSS growth: `{backend_memory_growth:.1f} MB`" if backend_memory_growth is not None else "- Backend RSS growth: `unknown`",
        "",
        "## Latency/FPS",
    ]
    for key, values in series.items():
        if not values:
            lines.append(f"- {key}: no samples")
            continue
        lines.append(
            f"- {key}: avg `{statistics.fmean(values):.1f}`, p95 `{percentile(values, 95):.1f}`, "
            f"min `{min(values):.1f}`, max `{max(values):.1f}`"
        )

    warnings = []
    p95_processing = percentile(series["processing_latency_ms"], 95)
    if p95_processing is not None and p95_processing > 900:
        warnings.append("Processing latency p95 exceeded 900 ms.")
    if backend_down_samples:
        warnings.append("Backend was unavailable during at least one sample.")
    if server_ws_drop_delta > 0:
        warnings.append("Server WebSocket dropped sends increased during the run.")
    if timeout_delta > 0:
        warnings.append("Inference timeouts occurred; inspect recovery and cooldown telemetry.")
    if backend_memory_growth is not None and backend_memory_growth > 200:
        warnings.append("Backend RSS grew by more than 200 MB during the run.")
    p95_cpu = percentile(series["backend_cpu_percent"], 95)
    if p95_cpu is not None and p95_cpu > 85:
        warnings.append("Backend CPU p95 exceeded 85%.")
    if samples and not any(sample.get("vision_streaming") for sample in samples):
        warnings.append("Vision stream was not active; this run only validates passive runtime health.")

    lines.extend(["", "## Warnings"])
    lines.extend([f"- {warning}" for warning in warnings] or ["- None"])
    summary_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


async def run(args):
    duration_s = args.duration_min * 60
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    samples_path = out_dir / f"{args.scenario}-{int(time.time())}.jsonl"
    summary_path = samples_path.with_suffix(".md")
    client = ApiClient(args.base_url, timeout=args.http_timeout)
    ws_stats = WsStats()

    tasks = [
        asyncio.create_task(sampler(client, args.sample_sec, duration_s, samples_path, ws_stats)),
    ]
    for _ in range(args.ws_clients):
        tasks.append(asyncio.create_task(websocket_client(args.base_url, args.channel, duration_s, args.ws_ping_hz, ws_stats)))

    if args.scenario in {"rapid-switch", "all"}:
        tasks.append(asyncio.create_task(drive_rapid_switch(client, duration_s)))
    if args.scenario in {"low-end", "all"}:
        tasks.append(asyncio.create_task(drive_low_end_mode(client, duration_s)))
    if args.scenario in {"volatility", "all"}:
        tasks.append(asyncio.create_task(drive_volatility(client, duration_s)))

    await asyncio.gather(*tasks)
    summarize(samples_path, summary_path, args.scenario)
    print(f"Wrote samples: {samples_path}")
    print(f"Wrote summary: {summary_path}")


def parse_args():
    parser = argparse.ArgumentParser(description="Run NeuroTrade runtime stress validation.")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--scenario", choices=["smoke", "endurance", "rapid-switch", "volatility", "low-end", "all"], default="smoke")
    parser.add_argument("--duration-min", type=float, default=1.0)
    parser.add_argument("--sample-sec", type=float, default=5.0)
    parser.add_argument("--ws-clients", type=int, default=2)
    parser.add_argument("--ws-ping-hz", type=float, default=2.0)
    parser.add_argument("--channel", default="vision")
    parser.add_argument("--http-timeout", type=float, default=10.0)
    parser.add_argument("--out-dir", default="ops/stress/runs")
    return parser.parse_args()


if __name__ == "__main__":
    asyncio.run(run(parse_args()))
