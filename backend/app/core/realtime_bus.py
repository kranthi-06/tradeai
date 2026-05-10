"""
NeuroTrade AI — Redis pub/sub realtime bus.
"""
import asyncio
import json
import logging
import secrets
from typing import Awaitable, Callable, Optional

from redis.asyncio import Redis

from app.core.config import settings

logger = logging.getLogger(__name__)


class RealtimeBus:
    def __init__(self):
        self._redis: Optional[Redis] = None
        self._listener_task: Optional[asyncio.Task] = None
        self._running = False

    async def connect(self):
        if self._redis is not None:
            return
        self._redis = Redis.from_url(settings.REDIS_URL, decode_responses=True)
        await self._redis.ping()
        logger.info("✅ Redis realtime bus connected")

    async def ping(self) -> bool:
        """Return True if Redis is reachable."""
        try:
            if self._redis is None:
                await self.connect()
            await self._redis.ping()
            return True
        except Exception:
            return False

    async def disconnect(self):
        self._running = False
        if self._listener_task:
            self._listener_task.cancel()
            try:
                await self._listener_task
            except asyncio.CancelledError:
                pass
            self._listener_task = None
        if self._redis is not None:
            await self._redis.aclose()
            self._redis = None
            logger.info("Redis realtime bus disconnected")

    async def publish(self, channel: str, payload: dict) -> bool:
        try:
            if self._redis is None:
                await self.connect()
            envelope = {
                "channel": channel,
                "data": payload,
            }
            await self._redis.publish(f"neurotrade:{channel}", json.dumps(envelope))
            return True
        except Exception as exc:
            logger.warning(f"Realtime bus publish skipped (Redis unavailable): {exc}")
            return False

    async def validate_loopback(self, timeout_seconds: float = 2.5) -> bool:
        """
        Publish a nonce to a private channel and wait for it via pubsub.
        Proves Redis pub/sub is working end-to-end for this service.
        """
        if self._redis is None:
            await self.connect()
        nonce = secrets.token_urlsafe(16)
        channel = "validate"
        pubsub = self._redis.pubsub()
        await pubsub.subscribe(f"neurotrade:{channel}")
        try:
            await self.publish(channel, {"nonce": nonce})
            deadline = asyncio.get_event_loop().time() + max(0.2, timeout_seconds)
            while asyncio.get_event_loop().time() < deadline:
                msg = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
                if not msg:
                    await asyncio.sleep(0.05)
                    continue
                raw = json.loads(msg["data"])
                if raw.get("data", {}).get("nonce") == nonce:
                    return True
            return False
        finally:
            await pubsub.close()

    async def start_listener(self, callback: Callable[[str, dict], Awaitable[None]]):
        if self._listener_task and not self._listener_task.done():
            return
        self._running = True
        self._listener_task = asyncio.create_task(self._listen_loop(callback))

    async def _listen_loop(self, callback: Callable[[str, dict], Awaitable[None]]):
        if self._redis is None:
            await self.connect()
        pubsub = self._redis.pubsub()
        await pubsub.psubscribe("neurotrade:*")
        logger.info("Redis realtime listener subscribed to neurotrade:*")
        try:
            while self._running:
                message = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
                if not message:
                    await asyncio.sleep(0.05)
                    continue
                try:
                    raw = json.loads(message["data"])
                    channel = raw.get("channel") or str(message["channel"]).replace("neurotrade:", "", 1)
                    data = raw.get("data", {})
                    await callback(channel, data)
                except Exception as exc:
                    logger.warning(f"Realtime bus message parse/broadcast failed: {exc}")
        finally:
            await pubsub.close()


realtime_bus = RealtimeBus()
