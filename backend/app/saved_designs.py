"""Designs kept in a user's account. A user can only ever reach their own."""

import json
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Path
from pydantic import AfterValidator, BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel
from sqlalchemy import delete, func, select

from app.accounts import CurrentUser
from app.database import Database, SavedDesign
from app.settings import get_settings

router = APIRouter(prefix="/api/designs", tags=["designs"])

MAX_BYTES = 200_000

DesignId = Annotated[str, Path(min_length=1, max_length=100)]


def _check_size(content: dict[str, Any]) -> dict[str, Any]:
    if len(json.dumps(content)) > MAX_BYTES:
        raise ValueError("too large")
    return content


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class DesignVersion(CamelModel):
    id: str
    updated_at: int


class DesignContent(CamelModel):
    # The frontend checks this itself when it reads it back; here it is only kept.
    content: Annotated[dict[str, Any], AfterValidator(_check_size)]
    updated_at: int = Field(ge=0, lt=2**53)


class NewVersion(DesignContent):
    # The version the browser made its changes to. None for a design the account lacks.
    replaces: int | None = None


@router.get("")
def list_designs(user: CurrentUser, db: Database) -> list[DesignVersion]:
    """Only which versions there are, so the browser fetches just what changed."""
    rows = db.execute(
        select(SavedDesign.id, SavedDesign.updated_at).where(SavedDesign.user_id == user.id)
    )
    return [DesignVersion(id=id, updated_at=updated_at) for id, updated_at in rows]


@router.get("/{design_id}")
def read_design(design_id: DesignId, user: CurrentUser, db: Database) -> DesignContent:
    design = db.get(SavedDesign, (user.id, design_id))
    if design is None:
        raise HTTPException(404, "This design is not in your account.")
    return DesignContent(content=design.content, updated_at=design.updated_at)


@router.put("/{design_id}", status_code=204)
def save_design(
    design_id: DesignId, new: NewVersion, user: CurrentUser, db: Database
) -> None:
    design = db.get(SavedDesign, (user.id, design_id))
    if design is None:
        limit = get_settings().max_designs
        count = db.scalar(
            select(func.count()).select_from(SavedDesign).where(SavedDesign.user_id == user.id)
        )
        if count is not None and count >= limit:
            raise HTTPException(409, f"An account can keep {limit} designs. Delete one first.")
        design = SavedDesign(user_id=user.id, id=design_id)
        db.add(design)
    elif design.updated_at not in (new.replaces, new.updated_at):
        # Overwriting it would lose what another browser saved in the meantime.
        raise HTTPException(412, "This design was changed somewhere else.")
    design.content = new.content
    design.updated_at = new.updated_at
    db.commit()


@router.delete("/{design_id}", status_code=204)
def delete_design(design_id: DesignId, user: CurrentUser, db: Database) -> None:
    db.execute(
        delete(SavedDesign).where(SavedDesign.user_id == user.id, SavedDesign.id == design_id)
    )
    db.commit()
