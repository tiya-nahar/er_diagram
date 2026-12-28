"""The database tables and how a request gets a connection."""

import logging
import time
from collections.abc import Iterator
from datetime import date, datetime
from functools import lru_cache
from typing import Annotated, Any
from uuid import UUID, uuid4

from fastapi import Depends, HTTPException
from sqlalchemy import JSON, BigInteger, DateTime, ForeignKey, MetaData, create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

from app.settings import get_settings

# Supabase offers everything in the "public" schema over the internet, so the
# tables live in one of their own that only this backend can reach.
SCHEMA = "er_genie"

log = logging.getLogger("uvicorn.error")


class Table(DeclarativeBase):
    metadata = MetaData(schema=SCHEMA)


class User(Table):
    __tablename__ = "users"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    email: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str]
    password_hash: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class LoginSession(Table):
    """One browser that is logged in. Only a hash of its secret token is kept."""

    __tablename__ = "sessions"

    token_hash: Mapped[str] = mapped_column(primary_key=True)
    user_id: Mapped[UUID] = mapped_column(ForeignKey(User.id, ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class SavedDesign(Table):
    __tablename__ = "designs"

    # The browser chooses the design's id, so it is only unique for its user.
    user_id: Mapped[UUID] = mapped_column(
        ForeignKey(User.id, ondelete="CASCADE"), primary_key=True
    )
    id: Mapped[str] = mapped_column(primary_key=True)
    # The design and its arrangement, exactly as the frontend keeps them.
    content: Mapped[dict[str, Any]] = mapped_column(JSON)
    # Milliseconds since 1970, set by the browser that made the change.
    updated_at: Mapped[int] = mapped_column(BigInteger)


class AssistantUse(Table):
    """How many questions a user asked on one day."""

    __tablename__ = "assistant_use"

    user_id: Mapped[UUID] = mapped_column(
        ForeignKey(User.id, ondelete="CASCADE"), primary_key=True
    )
    day: Mapped[date] = mapped_column(primary_key=True)
    questions: Mapped[int]


@lru_cache
def get_engine() -> Engine:
    """Connects on first use and creates the tables that do not exist yet."""
    url = get_settings().database_url.replace("postgres://", "postgresql://", 1)
    engine = create_engine(
        url.replace("postgresql://", "postgresql+psycopg://", 1),
        # Free databases allow few connections and close idle ones.
        pool_size=3,
        max_overflow=2,
        pool_pre_ping=True,
        connect_args={"connect_timeout": 10},
    )
    with engine.begin() as connection:
        connection.execute(text(f"CREATE SCHEMA IF NOT EXISTS {SCHEMA}"))
        Table.metadata.create_all(connection)
    return engine


# Seconds. Asking again and again with a wrong password gets the server blocked.
WAIT_AFTER_FAILURE = 30
_failed_at = float("-inf")


def open_database() -> Iterator[Session]:
    """Gives a request its own session and always closes it."""
    if not get_settings().database_url:
        log.warning("DATABASE_URL is not set, so there are no accounts.")
        raise HTTPException(503, "Accounts are not available right now.")
    global _failed_at
    if time.monotonic() - _failed_at < WAIT_AFTER_FAILURE:
        raise HTTPException(503, "Accounts are not available right now.")
    try:
        engine = get_engine()
    except OperationalError as error:
        _failed_at = time.monotonic()
        # The last line has the reason, and never the password.
        log.warning("No connection to the database: %s", str(error.orig).strip().split("\n")[-1])
        # The original message can contain the address, so it is not passed on.
        raise HTTPException(503, "Accounts are not available right now.") from error
    # The database is far away, so do not read everything again after each save.
    with Session(engine, expire_on_commit=False) as session:
        yield session


Database = Annotated[Session, Depends(open_database)]
