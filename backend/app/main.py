"""
NeuroTrade AI — Main FastAPI Application
Production-grade AI-powered trading intelligence platform.
"""
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import asyncio
import logging
import time

from app.core.config import settings
from app.core.websocket import ws_manager
from app.api import auth, market, signals, vision
from app.services.vision_engine import vision_engine

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("neurotrade")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan events."""
    logger.info("=" * 60)
    logger.info(f"  {settings.APP_NAME} v{settings.APP_VERSION}")
    logger.info(f"  Starting up...")
    logger.info("=" * 60)
    yield
    logger.info("Shutting down NeuroTrade AI...")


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


# === Middleware ===
@app.middleware("http")
async def add_process_time_header(request, call_next):
    start = time.time()
    response = await call_next(request)
    process_time = time.time() - start
    response.headers["X-Process-Time"] = str(round(process_time * 1000, 2))
    return response


# === API Routes ===
app.include_router(auth.router, prefix="/api/v1")
app.include_router(market.router, prefix="/api/v1")
app.include_router(signals.router, prefix="/api/v1")
app.include_router(vision.router, prefix="/api/v1")


# === WebSocket ===
@app.websocket("/ws/{channel}")
async def websocket_endpoint(websocket: WebSocket, channel: str = "default"):
    await ws_manager.connect(websocket, channel)
    try:
        while True:
            try:
                data = await asyncio.wait_for(websocket.receive_json(), timeout=1.0)
                if data.get("type") == "subscribe":
                    await ws_manager.send_personal(websocket, {"type": "subscribed", "channel": channel})
                    logger.info(f"Client subscribed to: {channel} | {data.get('symbol', 'all')}")
                elif data.get("type") == "start_live_reading":
                    await vision_engine.start(data.get("config", {}))
                    await ws_manager.send_personal(websocket, {"type": "vision_status", **vision_engine.status()})
                elif data.get("type") == "stop_live_reading":
                    await vision_engine.stop()
                    await ws_manager.send_personal(websocket, {"type": "vision_status", **vision_engine.status()})
                elif data.get("type") == "ping":
                    await ws_manager.send_personal(websocket, {"type": "pong"})
            except asyncio.TimeoutError:
                if channel in {"signals", "vision", "overlay"}:
                    await ws_manager.send_personal(websocket, await vision_engine.next_signal())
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
        "websocket": "/ws/{channel}",
    }


@app.get("/api/v1/status")
async def api_status():
    return {
        "status": "healthy",
        "version": settings.APP_VERSION,
        "connections": ws_manager.connection_count,
    }
