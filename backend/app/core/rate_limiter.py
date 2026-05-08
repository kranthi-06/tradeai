"""
NeuroTrade AI — Lightweight API rate limiting middleware.
Uses in-memory counters per client IP and route.
"""
from collections import defaultdict, deque
from time import time
from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, max_requests: int = 120, window_seconds: int = 60):
        super().__init__(app)
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.hits = defaultdict(deque)

    async def dispatch(self, request: Request, call_next):
        # Skip health and docs endpoints
        if request.url.path in {"/", "/api/v1/status", "/api/docs", "/api/redoc", "/openapi.json"}:
            return await call_next(request)

        now = time()
        client_ip = request.client.host if request.client else "unknown"
        key = f"{client_ip}:{request.url.path}"
        q = self.hits[key]

        while q and (now - q[0]) > self.window_seconds:
            q.popleft()

        if len(q) >= self.max_requests:
            retry_after = int(self.window_seconds - (now - q[0])) if q else self.window_seconds
            return JSONResponse(
                status_code=429,
                content={
                    "detail": "Rate limit exceeded",
                    "max_requests": self.max_requests,
                    "window_seconds": self.window_seconds,
                },
                headers={"Retry-After": str(max(1, retry_after))},
            )

        q.append(now)
        return await call_next(request)
