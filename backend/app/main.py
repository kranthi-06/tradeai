"""
NeuroTrade AI — Main FastAPI Application
Production-grade AI-powered trading intelligence platform.
MongoDB Atlas + Groq LLM + NewsAPI + Live Market Data.
"""
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import asyncio
import ctypes
import json
import logging
import os
import time
import sentry_sdk
from prometheus_fastapi_instrumentator import Instrumentator

from app.core.config import settings
from app.core.database import connect_db, disconnect_db, ping_db
from app.core.websocket import ws_manager
from app.core.rate_limiter import RateLimitMiddleware
from app.core.realtime_bus import realtime_bus

class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": self.formatTime(record, "%Y-%m-%dT%H:%M:%S"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=True)


def configure_logging():
    level_name = str(settings.LOG_LEVEL).upper()
    level = getattr(logging, level_name, logging.INFO)
    root = logging.getLogger()
    root.setLevel(level)
    root.handlers.clear()
    handler = logging.StreamHandler()
    if settings.LOG_JSON:
        handler.setFormatter(JsonFormatter())
    else:
        handler.setFormatter(logging.Formatter(
            "%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
        ))
    root.addHandler(handler)


configure_logging()
logger = logging.getLogger("neurotrade")
IS_DESKTOP_RUNTIME = os.getenv("NEUROTRADE_DESKTOP") == "1"
PROCESS_STARTED_AT = time.time()


def _mb(value: float) -> float:
    return round(float(value) / 1048576, 1)


def _process_stats() -> dict:
    stats = {
        "pid": os.getpid(),
        "uptime_seconds": round(time.time() - PROCESS_STARTED_AT, 1),
        "cpu_time_seconds": round(time.process_time(), 3),
        "memory_rss_mb": None,
        "memory_private_mb": None,
    }

    try:
        if os.name == "nt":
            class ProcessMemoryCountersEx(ctypes.Structure):
                _fields_ = [
                    ("cb", ctypes.c_ulong),
                    ("PageFaultCount", ctypes.c_ulong),
                    ("PeakWorkingSetSize", ctypes.c_size_t),
                    ("WorkingSetSize", ctypes.c_size_t),
                    ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                    ("PagefileUsage", ctypes.c_size_t),
                    ("PeakPagefileUsage", ctypes.c_size_t),
                    ("PrivateUsage", ctypes.c_size_t),
                ]

            counters = ProcessMemoryCountersEx()
            counters.cb = ctypes.sizeof(ProcessMemoryCountersEx)
            kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
            psapi = ctypes.WinDLL("psapi", use_last_error=True)
            kernel32.GetCurrentProcess.restype = ctypes.c_void_p
            psapi.GetProcessMemoryInfo.argtypes = [
                ctypes.c_void_p,
                ctypes.POINTER(ProcessMemoryCountersEx),
                ctypes.c_ulong,
            ]
            psapi.GetProcessMemoryInfo.restype = ctypes.c_int
            handle = kernel32.GetCurrentProcess()
            ok = psapi.GetProcessMemoryInfo(handle, ctypes.byref(counters), counters.cb)
            if ok:
                stats["memory_rss_mb"] = _mb(counters.WorkingSetSize)
                stats["memory_private_mb"] = _mb(counters.PrivateUsage)
            return stats

        if hasattr(os, "sysconf") and os.path.exists("/proc/self/statm"):
            with open("/proc/self/statm", encoding="utf-8") as handle:
                parts = handle.read().split()
            if len(parts) >= 2:
                page_size = os.sysconf("SC_PAGE_SIZE")
                stats["memory_rss_mb"] = _mb(int(parts[1]) * page_size)
    except Exception:
        pass

    return stats

if settings.SENTRY_DSN:
    sentry_sdk.init(
        dsn=settings.SENTRY_DSN,
        traces_sample_rate=0.2 if settings.is_production else 1.0,
        environment=settings.ENVIRONMENT,
        release=settings.APP_VERSION,
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan events."""
    logger.info("=" * 60)
    logger.info(f"  {settings.APP_NAME} v{settings.APP_VERSION}")
    logger.info(f"  Starting up...")
    logger.info("=" * 60)

    # Fail-fast config validation. Desktop mode is a local vision runtime and
    # must boot even when cloud services are unavailable.
    missing = []
    if not IS_DESKTOP_RUNTIME and not settings.MONGODB_URI:
        missing.append("MONGODB_URI")
    if not settings.REDIS_URL:
        missing.append("REDIS_URL")
    if not IS_DESKTOP_RUNTIME and not settings.JWT_SECRET:
        missing.append("JWT_SECRET")
    if not IS_DESKTOP_RUNTIME and not settings.GROQ_API_KEY:
        missing.append("GROQ_API_KEY")
    if not IS_DESKTOP_RUNTIME and not settings.NEWS_API_KEY:
        missing.append("NEWS_API_KEY")
    if missing:
        raise RuntimeError(f"Missing required environment variables: {', '.join(missing)}")

    # Connect to MongoDB Atlas
    if IS_DESKTOP_RUNTIME:
        logger.info("Desktop runtime active: skipping MongoDB startup")
    else:
        try:
            await connect_db()
            logger.info("MongoDB Atlas connected")
        except Exception as e:
            logger.error(f"MongoDB connection failed: {e}")
            raise

    # Connect Redis realtime bus
    if IS_DESKTOP_RUNTIME:
        logger.info("Desktop runtime active: using direct WebSocket vision stream")
    else:
        try:
            await realtime_bus.connect()
            await realtime_bus.start_listener(lambda channel, data: ws_manager.broadcast(data, channel))
            logger.info("Redis realtime bus connected")
        except Exception as e:
            logger.warning(f"Redis realtime bus unavailable, websockets will run in single-node mode: {e}")

    logger.info("✅ Groq API key configured")
    logger.info("✅ NewsAPI key configured")
    logger.info("✅ JWT secret configured")

    logger.info("=" * 60)
    logger.info("  🚀 NeuroTrade AI is LIVE")
    logger.info("=" * 60)

    yield

    # Shutdown
    await realtime_bus.disconnect()
    await disconnect_db()
    logger.info("NeuroTrade AI shut down")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="World-class AI-powered trading intelligence & market analysis platform",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Rate limiting (tighten in production if needed)
app.add_middleware(
    RateLimitMiddleware,
    max_requests=90 if settings.is_production else 180,
    window_seconds=60,
)
Instrumentator().instrument(app).expose(app, endpoint="/metrics", tags=["Observability"])


# === Middleware ===
@app.middleware("http")
async def add_process_time_header(request, call_next):
    start = time.time()
    response = await call_next(request)
    process_time = time.time() - start
    response.headers["X-Process-Time"] = str(round(process_time * 1000, 2))
    return response


# === API Routes ===
if IS_DESKTOP_RUNTIME:
    # Keep desktop overlay startup fast. Heavy market/news/backtest modules are
    # loaded only by the hosted/API runtime, while vision loads its model lazily.
    from app.api import vision
    app.include_router(vision.router, prefix="/api/v1")
else:
    from app.api import auth, market, signals, vision
    from app.api import news as news_api
    from app.api import opportunities as opp_api
    from app.api import ai as ai_api
    from app.api import backtest as backtest_api
    from app.api import notify as notify_api
    from app.api import validate as validate_api

    app.include_router(auth.router, prefix="/api/v1")
    app.include_router(market.router, prefix="/api/v1")
    app.include_router(signals.router, prefix="/api/v1")
    app.include_router(vision.router, prefix="/api/v1")
    app.include_router(news_api.router, prefix="/api/v1")
    app.include_router(opp_api.router, prefix="/api/v1")
    app.include_router(ai_api.router, prefix="/api/v1")
    app.include_router(backtest_api.router, prefix="/api/v1")
    app.include_router(notify_api.router, prefix="/api/v1")
    app.include_router(validate_api.router, prefix="/api/v1")


# === WebSocket ===
@app.websocket("/ws/{channel}")
async def websocket_endpoint(websocket: WebSocket, channel: str = "default"):
    await ws_manager.connect(websocket, channel)
    try:
        while True:
            try:
                data = await asyncio.wait_for(websocket.receive_json(), timeout=30.0)

                if data.get("type") == "subscribe":
                    await ws_manager.send_personal(websocket, {"type": "subscribed", "channel": channel})
                    logger.info(f"Client subscribed to: {channel}")

                elif data.get("type") == "ping":
                    await ws_manager.send_personal(websocket, {"type": "pong"})

                elif data.get("type") == "get_signal":
                    # Real-time signal request
                    symbol = data.get("symbol", "RELIANCE.NS")
                    from app.services.market_data import market_service
                    from app.services.technical_analysis import technical_service
                    from app.services.ai_signals import ai_signal_service

                    market_data = await market_service.get_stock_data(symbol, "1d")
                    if "error" not in market_data:
                        indicators = technical_service.calculate_all(market_data.get("data", []))
                        indicators["last_price"] = market_data.get("last_price", 0)
                        signal = await ai_signal_service.generate_signal(indicators)
                        signal["symbol"] = symbol
                        signal["type"] = "signal_update"
                        await ws_manager.send_personal(websocket, signal)

            except asyncio.TimeoutError:
                # Send heartbeat
                await ws_manager.send_personal(websocket, {"type": "heartbeat"})

    except WebSocketDisconnect:
        await ws_manager.disconnect(websocket, channel)
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        await ws_manager.disconnect(websocket, channel)


# === Root ===
@app.get("/")
async def root():
    return {
        "name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "operational",
        "docs": "/api/docs",
        "endpoints": {
            "market": "/api/v1/market",
            "signals": "/api/v1/signals",
            "news": "/api/v1/news",
            "opportunities": "/api/v1/opportunities",
            "backtest": "/api/v1/backtest",
            "ai": "/api/v1/ai",
            "auth": "/api/v1/auth",
            "websocket": "/ws/{channel}",
        },
    }


@app.get("/api/v1/status")
async def api_status():
    return {
        "status": "healthy",
        "version": settings.APP_VERSION,
        "connections": ws_manager.connection_count,
        "websocket": ws_manager.stats(),
        "process": _process_stats(),
        "services": {
            "mongodb": bool(settings.MONGODB_URI),
            "groq": bool(settings.GROQ_API_KEY),
            "newsapi": bool(settings.NEWS_API_KEY),
        },
    }

@app.get("/api/v1/live")
async def liveness():
    """Liveness probe (process up)."""
    return {"alive": True, "version": settings.APP_VERSION}


@app.get("/status")
async def status_alias():
    return await api_status()


@app.get("/live")
async def live_alias():
    return await liveness()


@app.get("/api/v1/ready")
async def readiness():
    """Readiness probe (DB/Redis reachability)."""
    mongo_ok = await ping_db() if settings.MONGODB_URI else False
    redis_ok = await realtime_bus.ping() if settings.REDIS_URL else False
    ready = mongo_ok and redis_ok
    return {
        "ready": ready,
        "services": {
            "mongodb": mongo_ok,
            "redis": redis_ok,
        },
        "environment": settings.ENVIRONMENT,
    }
