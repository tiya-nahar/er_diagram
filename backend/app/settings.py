"""Secrets and settings, from backend/.env here or from the host's settings when live."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).parents[1] / ".env", env_file_encoding="utf-8-sig", extra="ignore"
    )

    database_url: str = ""
    gemini_api_key: str = ""
    # Free models are often overloaded, so the other one is asked when one is. The larger
    # models took too long or were nearly always busy when this was tried in December 2026.
    gemini_models: list[str] = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite"]
    # Each question uses the site's shared free quota.
    daily_questions: int = 20
    max_designs: int = 50


@lru_cache
def get_settings() -> Settings:
    return Settings()
