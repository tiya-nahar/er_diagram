"""Registering, logging in and finding out who is asking."""

import hashlib
import secrets
import time
from datetime import UTC, datetime, timedelta
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from pydantic import AfterValidator, BaseModel, EmailStr, Field, StringConstraints
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from app.database import Database, LoginSession, User

router = APIRouter(prefix="/api", tags=["accounts"])

COOKIE = "er_genie_session"
STAYS_LOGGED_IN = timedelta(days=30)

hasher = PasswordHasher()
# Checked when the email is unknown, so that takes as long as a wrong password
# and the time does not reveal who has an account.
UNKNOWN_USER_HASH = hasher.hash(secrets.token_urlsafe())

MAX_FAILURES = 10
FAILURE_WINDOW = 15 * 60
_failures: dict[str, list[float]] = {}

Email = Annotated[EmailStr, AfterValidator(str.lower)]


class Credentials(BaseModel):
    email: Email
    password: str = Field(max_length=200)


class Registration(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    email: Email
    password: str = Field(min_length=8, max_length=200)


class Account(BaseModel):
    id: str
    name: str
    email: str


class Me(BaseModel):
    user: Account | None


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _account(user: User) -> Account:
    return Account(id=str(user.id), name=user.name, email=user.email)


def _start_session(db: Database, user: User, response: Response) -> None:
    token = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    db.execute(delete(LoginSession).where(LoginSession.expires_at < now))
    db.add(
        LoginSession(
            token_hash=_hash_token(token), user_id=user.id, expires_at=now + STAYS_LOGGED_IN
        )
    )
    db.commit()
    response.set_cookie(
        COOKIE,
        token,
        max_age=int(STAYS_LOGGED_IN.total_seconds()),
        httponly=True,  # Scripts on the page cannot read it.
        secure=True,
        samesite="lax",  # Other sites cannot make requests with it.
    )


def _recent_failures(email: str) -> list[float]:
    now = time.monotonic()
    for key, times in list(_failures.items()):
        recent = [moment for moment in times if now - moment < FAILURE_WINDOW]
        if recent:
            _failures[key] = recent
        else:
            del _failures[key]
    return _failures.get(email, [])


def find_user(
    db: Database, token: Annotated[str | None, Cookie(alias=COOKIE)] = None
) -> User | None:
    if not token:
        return None
    return db.scalar(
        select(User)
        .join(LoginSession)
        .where(
            LoginSession.token_hash == _hash_token(token),
            LoginSession.expires_at > datetime.now(UTC),
        )
    )


def require_user(user: Annotated[User | None, Depends(find_user)]) -> User:
    if user is None:
        raise HTTPException(401, "Please log in first.")
    return user


CurrentUser = Annotated[User, Depends(require_user)]


@router.post("/register", status_code=201)
def register(form: Registration, db: Database, response: Response) -> Account:
    user = User(
        name=form.name,
        email=form.email,
        password_hash=hasher.hash(form.password),
        created_at=datetime.now(UTC),
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError as error:
        raise HTTPException(409, "There is already an account with this email.") from error
    _start_session(db, user, response)
    return _account(user)


@router.post("/login")
def login(form: Credentials, db: Database, response: Response) -> Account:
    if len(_recent_failures(form.email)) >= MAX_FAILURES:
        raise HTTPException(429, "Too many wrong tries. Please wait 15 minutes.")
    user = db.scalar(select(User).where(User.email == form.email))
    try:
        hasher.verify(user.password_hash if user else UNKNOWN_USER_HASH, form.password)
    except VerificationError:
        user = None
    if user is None:
        _failures.setdefault(form.email, []).append(time.monotonic())
        raise HTTPException(401, "The email or password is not right.")
    _failures.pop(form.email, None)
    _start_session(db, user, response)
    return _account(user)


@router.post("/logout", status_code=204)
def logout(
    db: Database, response: Response, token: Annotated[str | None, Cookie(alias=COOKIE)] = None
) -> None:
    if token:
        db.execute(delete(LoginSession).where(LoginSession.token_hash == _hash_token(token)))
        db.commit()
    response.delete_cookie(COOKIE, httponly=True, secure=True, samesite="lax")


@router.get("/me")
def me(user: Annotated[User | None, Depends(find_user)]) -> Me:
    return Me(user=_account(user) if user else None)


@router.delete("/me", status_code=204)
def delete_account(user: CurrentUser, db: Database, response: Response) -> None:
    """Also deletes the user's sessions, designs and assistant counts."""
    db.execute(delete(User).where(User.id == user.id))
    db.commit()
    response.delete_cookie(COOKIE, httponly=True, secure=True, samesite="lax")
