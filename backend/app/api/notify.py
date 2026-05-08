"""
NeuroTrade AI — Notification webhook receiver.
Receives Alertmanager webhooks and logs them (and can be extended to Slack/email).
"""
import logging
from fastapi import APIRouter, Request

logger = logging.getLogger("neurotrade.notify")

router = APIRouter(prefix="/notify", tags=["Notifications"])


@router.post("/webhook/alertmanager")
async def alertmanager_webhook(request: Request):
    payload = await request.json()
    logger.warning("ALERTMANAGER_WEBHOOK %s", payload)
    return {"ok": True}

