"""
NeuroTrade AI — MongoDB Atlas Database Layer
Async MongoDB connection using Motor with connection pooling.
"""
import logging
from motor.motor_asyncio import AsyncIOMotorClient
from app.core.config import settings

logger = logging.getLogger(__name__)

# Global MongoDB client & database references
_client: AsyncIOMotorClient = None
_db = None


async def connect_db():
    """Initialize MongoDB Atlas connection."""
    global _client, _db
    try:
        _client = AsyncIOMotorClient(
            settings.MONGODB_URI,
            maxPoolSize=50,
            minPoolSize=5,
            serverSelectionTimeoutMS=5000,
            connectTimeoutMS=10000,
        )
        _db = _client[settings.MONGODB_DB_NAME]
        # Verify connection
        await _client.admin.command("ping")
        logger.info(f"✅ Connected to MongoDB Atlas — database: {settings.MONGODB_DB_NAME}")

        # Create indexes
        await _ensure_indexes()
        return _db
    except Exception as e:
        logger.error(f"❌ MongoDB connection failed: {e}")
        raise


async def disconnect_db():
    """Close MongoDB connection."""
    global _client
    if _client:
        _client.close()
        logger.info("MongoDB connection closed")

async def ping_db() -> bool:
    """Return True if MongoDB connection is alive."""
    if _client is None:
        return False
    try:
        await _client.admin.command("ping")
        return True
    except Exception:
        return False


async def _ensure_indexes():
    """Create necessary indexes for performance."""
    try:
        # Users
        await _db.users.create_index("email", unique=True)
        await _db.users.create_index("username", unique=True)

        # Signals
        await _db.signals.create_index([("symbol", 1), ("created_at", -1)])
        await _db.signals.create_index("created_at", expireAfterSeconds=86400 * 30)

        # AI Predictions
        await _db.predictions.create_index([("symbol", 1), ("created_at", -1)])

        # Sentiment
        await _db.sentiment.create_index([("symbol", 1), ("analyzed_at", -1)])
        await _db.sentiment.create_index("analyzed_at", expireAfterSeconds=86400 * 7)

        # News
        await _db.news.create_index("published_at", expireAfterSeconds=86400 * 3)
        await _db.news.create_index([("source", 1), ("published_at", -1)])

        # Technical Indicators
        await _db.indicators.create_index([("symbol", 1), ("timeframe", 1), ("calculated_at", -1)])

        # Watchlists
        await _db.watchlists.create_index("user_id")

        # Auth sessions
        await _db.sessions.create_index([("user_id", 1), ("created_at", -1)])
        await _db.sessions.create_index("jti", unique=True)
        await _db.sessions.create_index("expires_at", expireAfterSeconds=0)

        # User API keys
        await _db.user_api_keys.create_index([("user_id", 1), ("created_at", -1)])
        await _db.user_api_keys.create_index([("user_id", 1), ("name", 1)], unique=True)

        # AI Logs
        await _db.ai_logs.create_index("created_at", expireAfterSeconds=86400 * 14)

        # Backtest runs
        await _db.backtests.create_index([("symbol", 1), ("timeframe", 1), ("created_at", -1)])
        await _db.backtests.create_index("created_at", expireAfterSeconds=86400 * 120)

        logger.info("✅ MongoDB indexes created")
    except Exception as e:
        logger.warning(f"Index creation warning: {e}")


def get_db():
    """Get the active database instance."""
    if _db is None:
        raise RuntimeError("Database not initialized. Call connect_db() first.")
    return _db


def get_collection(name: str):
    """Get a specific MongoDB collection."""
    return get_db()[name]
