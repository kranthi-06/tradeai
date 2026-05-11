"""
NeuroTrade AI — Core Configuration
Centralized, environment-driven settings for production runtime.
"""
from pydantic_settings import BaseSettings
from pydantic import field_validator
from typing import List


class Settings(BaseSettings):
    # Application
    APP_NAME: str = "NeuroTrade AI"
    APP_VERSION: str = "2.0.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    LOG_LEVEL: str = "INFO"
    LOG_JSON: bool = False
    SECRET_KEY: str = ""
    JWT_SECRET: str = ""
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    # MongoDB Atlas
    MONGODB_URI: str = ""
    MONGODB_DB_NAME: str = "neurotrade"

    # Groq API (for AI explanations, summaries, reasoning)
    GROQ_API_KEY: str = ""

    # NewsAPI (for live financial news)
    NEWS_API_KEY: str = ""

    # Real-time infrastructure
    REDIS_URL: str = "redis://localhost:6379/0"
    WEBSOCKET_URL: str = "ws://localhost:8000"
    SENTRY_DSN: str = ""

    # CORS
    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:3001,http://localhost:5173"

    # AI Models
    MODEL_DIR: str = "./models"
    YOLO_MODEL_PATH: str = "../best.pt"

    @field_validator("DEBUG", mode="before")
    @classmethod
    def parse_debug(cls, value):
        if isinstance(value, bool):
            return value
        if isinstance(value, str):
            normalized = value.strip().lower()
            if normalized in {"release", "prod", "production", "false", "0", "off", "no"}:
                return False
            if normalized in {"debug", "dev", "development", "true", "1", "on", "yes"}:
                return True
        return value

    @field_validator("ENVIRONMENT", mode="before")
    @classmethod
    def parse_environment(cls, value):
        if isinstance(value, str):
            normalized = value.strip().lower()
            if normalized in {"prod", "production"}:
                return "production"
            if normalized in {"dev", "development"}:
                return "development"
            if normalized in {"test", "testing"}:
                return "testing"
        return value

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",")]

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT == "production"

    @property
    def secret_key(self) -> str:
        """
        Backward-compatible accessor for JWT key.
        Fails fast if JWT secret is not configured.
        """
        if self.JWT_SECRET:
            return self.JWT_SECRET
        raise ValueError("JWT_SECRET is required")

    model_config = {
        "env_file": ".env",
        "env_file_encoding": "utf-8-sig",
        "case_sensitive": True,
        "extra": "ignore",
    }


settings = Settings()
