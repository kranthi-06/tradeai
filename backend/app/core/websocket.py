"""
NeuroTrade AI — WebSocket Manager
"""
from typing import Dict, Set
from fastapi import WebSocket
import asyncio
import logging
import time
from datetime import datetime, timezone

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Manages WebSocket connections for real-time data streaming."""

    def __init__(self):
        self.active_connections: Dict[str, Set[WebSocket]] = {}
        self._send_locks: Dict[WebSocket, asyncio.Lock] = {}
        self._lock = asyncio.Lock()
        self._sequence = 0
        self.messages_sent = 0
        self.messages_dropped = 0
        self.slow_sends = 0
        self.last_send_latency_ms = 0.0

    async def connect(self, websocket: WebSocket, channel: str = "default"):
        await websocket.accept()
        async with self._lock:
            if channel not in self.active_connections:
                self.active_connections[channel] = set()
            self.active_connections[channel].add(websocket)
            self._send_locks.setdefault(websocket, asyncio.Lock())
        logger.info(f"Client connected to channel: {channel} | Total: {len(self.active_connections.get(channel, set()))}")

    async def disconnect(self, websocket: WebSocket, channel: str = "default"):
        async with self._lock:
            if channel in self.active_connections:
                self.active_connections[channel].discard(websocket)
                if not self.active_connections[channel]:
                    del self.active_connections[channel]
            if not any(websocket in sockets for sockets in self.active_connections.values()):
                self._send_locks.pop(websocket, None)
        logger.info(f"Client disconnected from channel: {channel}")

    async def broadcast(self, message: dict, channel: str = "default"):
        """Broadcast message to all clients on a channel."""
        async with self._lock:
            connections = tuple(self.active_connections.get(channel, set()))
        if not connections:
            return

        self._sequence += 1
        message = {
            **message,
            "sent_at": datetime.now(timezone.utc).isoformat(),
            "ws_sequence": self._sequence,
            "ws_channel": channel,
        }

        results = await asyncio.gather(
            *(self._safe_send(connection, message) for connection in connections),
            return_exceptions=True,
        )
        disconnected = {
            connection
            for connection, result in zip(connections, results)
            if result is False or isinstance(result, Exception)
        }
        for conn in disconnected:
            await self.disconnect(conn, channel)

    async def send_personal(self, websocket: WebSocket, message: dict):
        """Send message to a specific client."""
        try:
            await self._safe_send(websocket, message)
        except Exception:
            logger.error("Failed to send personal message")

    async def _safe_send(self, websocket: WebSocket, message: dict) -> bool:
        lock = self._send_locks.setdefault(websocket, asyncio.Lock())
        started = time.perf_counter()
        try:
            async with lock:
                await asyncio.wait_for(websocket.send_json(message), timeout=2.0)
            elapsed_ms = (time.perf_counter() - started) * 1000
            self.last_send_latency_ms = round(elapsed_ms, 1)
            self.messages_sent += 1
            if elapsed_ms > 80:
                self.slow_sends += 1
            return True
        except Exception:
            self.messages_dropped += 1
            return False

    @property
    def connection_count(self) -> int:
        return sum(len(conns) for conns in self.active_connections.values())

    def stats(self) -> dict:
        return {
            "connections": self.connection_count,
            "channels": {channel: len(conns) for channel, conns in self.active_connections.items()},
            "messages_sent": self.messages_sent,
            "messages_dropped": self.messages_dropped,
            "slow_sends": self.slow_sends,
            "last_send_latency_ms": self.last_send_latency_ms,
            "sequence": self._sequence,
        }


# Global instance
ws_manager = ConnectionManager()
