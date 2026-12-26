from __future__ import annotations

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = ROOT_DIR / "backend" / "twiggy_genie.db"
DEFAULT_DATASET_DIR = ROOT_DIR / "data" / "extracted" / "twiggy_genie_v1"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(ROOT_DIR / ".env"), str(ROOT_DIR / "backend" / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Twiggy Genie"
    app_version: str = "1.0.0"
    database_url: str = f"sqlite:///{DEFAULT_DB_PATH.as_posix()}"
    app_secret_key: str = "twiggy-genie-dev-secret-change-in-production"
    token_ttl_hours: int = 168
    eval_token_ttl_hours: int = 24
    confirmation_ttl_seconds: int = 600
    high_value_threshold_inr: int = 2000
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"
    dataset_dir: str = str(DEFAULT_DATASET_DIR)

    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    simulator_auto_advance_seconds: int = 0

    @property
    def sqlalchemy_database_url(self) -> str:
        """Normalizes Render/Heroku postgres:// URLs for SQLAlchemy + psycopg3."""
        url = (self.database_url or "").strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://"):]
        if url.startswith("postgresql://") and "+psycopg" not in url and "+asyncpg" not in url:
            return "postgresql+psycopg://" + url[len("postgresql://"):]
        return url

    @property
    def database_backend(self) -> str:
        url = self.sqlalchemy_database_url.lower()
        if url.startswith("postgresql"):
            return "postgresql"
        return "sqlite"

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key.strip())

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def resolved_dataset_dir(self) -> Path:
        p = Path(self.dataset_dir)
        if not p.is_absolute():
            p = ROOT_DIR / p
        return p


settings = Settings()
