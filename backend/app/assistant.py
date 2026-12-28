"""The AI assistant. It answers and proposes changes; only the user applies them."""

import logging
import time
from datetime import UTC, datetime
from typing import Any, Literal

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError

from app.accounts import CurrentUser
from app.assistant_steps import Step, StepError, StepReader
from app.database import AssistantUse, Database
from app.design import Design
from app.settings import get_settings

router = APIRouter(prefix="/api/assistant", tags=["assistant"])
log = logging.getLogger("uvicorn.error")

URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
# The website's host gives up on an answer after about 26 seconds.
TIME_LIMIT = 24
WHOLE_TOPIC = 8  # Entities.
LONGEST_WAIT = 15  # For one model.
ROUNDS = 3  # How often each model is asked.
TIME_FOR_ONE_TRY = 6

UNTITLED = "Untitled design"  # What the frontend calls a new one.

INSTRUCTIONS = """\
You are the assistant inside ER Genie, a tool for designing databases with ER diagrams.
The people using it are mostly students. Answer in short, simple sentences and plain
text without Markdown, in the language and script of their last message. An English message
gets English. Hindi typed in English letters, such as "library ka diagram banao", gets Hindi
in English letters, never Devanagari. Names in the design stay English.

You get the current design and a message. Return "reply" and "steps".
- Asked a question, or for an explanation or a review: answer in "reply", leave "steps" empty.
- Asked to create or change something: put every change in "steps", in an order that works,
  and say in one or two sentences in "reply" what you propose and what you assumed.
  The user sees the steps and decides, so never say that something is already done.
- Asked for the diagram, design or database of a whole topic, such as "ER diagram for a
  hotel": it is a "whole_topic". Make a complete one with 8 to 10 entities, even if only a
  few were mentioned. List them all in "plan" first, then add and connect every one.
  Include the people, places, things and events of that topic, each with 3 to 5 attributes,
  and a way from every entity to every other one over relationships. It is only a
  "small_design" if they ask for a small or simple one, or for exactly the entities they list.
- While the design is called "Untitled design", also give it a short fitting "title".
- Change only what was asked. Use the exact names from the design for things that exist.
- Asked for something that is not about databases: say what you can help with instead.

Good designs:
- Every entity has a key that is really unique, usually an id or number. A date or a name
  is not. A weak entity has a partial key and one relationship that
  "identifies" it, with its owner on the side with count 1.
- Do not add foreign keys as attributes. Relationships create them.
- Relationships cannot have attributes. If one needs them, such as a grade or a date, make
  an entity for it (Enrollment) with a key, connected to both sides.
- An attribute with several values, such as phone numbers, is multivalued. One with parts,
  such as an address, is composite, and its parts name it in part_of.
- Use names people would write: "Student", "Birth date", and verbs such as "Enrolls".
- Counts: a customer places many orders, and an order has one customer. With Customer first
  and Order second, first_count is "1" and second_count is "N".
"""


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(max_length=6000)


class Question(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    design: Design
    history: list[Turn] = Field(default_factory=list, max_length=10)


class Answer(BaseModel):
    reply: str
    # For people to read, and the same changes for the frontend to check and apply.
    changes: list[str]
    operations: list[dict[str, Any]]
    questions_left: int


class Draft(BaseModel):
    """The form the AI has to fill in, from top to bottom, so it plans before it writes."""

    request: Literal["whole_topic", "small_design", "change", "question"]
    plan: list[str] = Field(
        default_factory=list, description="whole_topic: the names of all 8 to 10 entities."
    )
    reply: str
    title: str | None = Field(default=None, description="Only for an untitled design.")
    steps: list[Step] = Field(default_factory=list)


@router.post("")
def ask(question: Question, user: CurrentUser, db: Database) -> Answer:
    if not get_settings().gemini_api_key:
        raise HTTPException(503, "The assistant is not available right now.")
    left = _count_question(db, user.id)
    try:
        reply, reader = _answer(question)
    except HTTPException:
        # An answer that never came does not count.
        _change_count(db, user.id, -1)
        raise
    return Answer(
        reply=reply,
        changes=reader.changes,
        operations=reader.operations,
        questions_left=left,
    )


def _answer(question: Question) -> tuple[str, StepReader]:
    deadline = time.monotonic() + TIME_LIMIT
    contents = [
        {"role": "user" if t.role == "user" else "model", "parts": [{"text": t.text}]}
        for t in question.history
    ]
    message = (
        f'The design "{question.design.name}" now:\n{describe(question.design)}\n\n'
        f"Message:\n{question.message}"
    )
    contents.append({"role": "user", "parts": [{"text": message}]})

    def may_correct() -> bool:
        """Once, if there is time."""
        is_first = len(contents) == len(question.history) + 1
        return is_first and deadline - time.monotonic() > TIME_FOR_ONE_TRY

    title = None
    unfinished = None
    while True:
        try:
            text = _ask_gemini(contents, deadline)
        except HTTPException:
            if unfinished:
                return unfinished
            raise
        try:
            draft = Draft.model_validate_json(text)
            reader = StepReader(question.design)
            title = title or draft.title
            if draft.steps and title and question.design.name == UNTITLED:
                reader.name_design(title)
            for step in draft.steps:
                reader.read(step)
            missing = _what_is_missing(draft, reader)
            if missing and may_correct():
                # Something small is still better than nothing.
                unfinished = draft.reply, reader
                raise StepError(missing)
            # The user never saw the unfinished design, so a reply about its correction
            # would only confuse them.
            return unfinished[0] if unfinished else draft.reply, reader
        except (ValidationError, StepError) as error:
            log.warning("The assistant's answer did not fit: %s", str(error)[:300])
            if not may_correct():
                if unfinished:
                    return unfinished
                raise HTTPException(
                    502, "The assistant's answer did not fit your design. Try other words."
                ) from error
            # One chance to correct it.
            contents += [
                {"role": "model", "parts": [{"text": text}]},
                {"role": "user", "parts": [{"text": f"{error} Send all steps again, corrected."}]},
            ]


def _what_is_missing(draft: Draft, reader: StepReader) -> str:
    """The AI does not always finish a large design, so this counts."""
    if draft.request != "whole_topic":
        return ""
    problems = []
    if len(reader.entities) < WHOLE_TOPIC:
        problems.append(
            f"The design has only {len(reader.entities)} entities. "
            f"A whole topic needs at least {WHOLE_TOPIC}."
        )
    # The largest group is the design; the others still need a way to reach it.
    for group in _connected_groups(reader)[1:]:
        problems.append(
            f"Nothing connects {', '.join(group)} to the other entities. Add the relationship "
            "that is missing, such as which employee works on which project."
        )
    return " ".join(problems)


def _connected_groups(reader: StepReader) -> list[list[str]]:
    """The names of entities that can reach each other over relationships, largest first."""
    groups = [{entity.id} for entity in reader.entities.values()]
    for relationship in reader.relationships:
        touched = [g for g in groups if g & set(relationship.entities)]
        groups = [g for g in groups if g not in touched] + [set().union(*touched)]
    names = {entity.id: entity.name for entity in reader.entities.values()}
    return sorted(([names[id] for id in g] for g in groups), key=len, reverse=True)


def _ask_gemini(contents: list[dict[str, Any]], deadline: float) -> str:
    """Asks one model after the other until one has time to answer."""
    settings = get_settings()
    body = {
        "system_instruction": {"parts": [{"text": INSTRUCTIONS}]},
        "contents": contents,
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseJsonSchema": Draft.model_json_schema(),
            "thinkingConfig": {"thinkingLevel": "low"},
        },
    }
    for model in settings.gemini_models * ROUNDS:
        time_left = deadline - time.monotonic()
        if time_left < 2:
            break
        try:
            response = httpx.post(
                URL.format(model=model),
                headers={"x-goog-api-key": settings.gemini_api_key},
                json=body,
                timeout=min(LONGEST_WAIT, time_left),
            )
        except httpx.HTTPError as error:
            log.warning("%s did not answer: %s", model, type(error).__name__)
            continue
        if response.status_code == 200:
            return _text_of(response)
        log.warning("%s answered %s: %s", model, response.status_code, response.text[:300])
    raise HTTPException(503, "The assistant is very busy right now. Please try again in a minute.")


def _text_of(response: httpx.Response) -> str:
    try:
        parts = response.json()["candidates"][0]["content"]["parts"]
        return "".join(part.get("text", "") for part in parts if not part.get("thought"))
    except (KeyError, IndexError) as error:
        raise HTTPException(502, "The assistant has no answer to this. Try other words.") from error


def describe(design: Design) -> str:
    """The design in words. Shorter than its JSON, and without ids to mix up."""
    if not design.entities:
        return "(empty)"
    names = {entity.id: entity.name for entity in design.entities}
    lines = []
    for entity in design.entities:
        attribute_names = {a.id: a.name for a in entity.attributes}
        role = "partial" if entity.kind == "weak" else "primary"
        key = next((k.attribute_ids for k in entity.keys if k.role == role), [])
        by_links = entity.kind == "associative" and not key
        lines.append(
            f"{entity.kind} entity {entity.name}"
            + (" (identified by its relationships, needs no key)" if by_links else "")
        )
        for a in entity.attributes:
            facts = [
                a.kind,
                a.data_type,
                f"{role} key" if a.id in key else "",
                "" if a.nullable else "required",
                f"part of {attribute_names[a.parent_id]}" if a.parent_id else "",
            ]
            lines.append(f"  - {a.name} ({', '.join(filter(None, facts))})")
    owning = {entity.owning_relationship_id: entity.name for entity in design.entities}
    for r in design.relationships:
        sides = [
            f"{names[p.entity_id]} [count {p.multiplicity}"
            + (", required" if p.participation == "total" else "")
            + (f", role {p.role}" if p.role else "")
            + "]"
            for p in r.participants
        ]
        identifies = f", identifies {owning[r.id]}" if r.id in owning else ""
        lines.append(f"relationship {r.name}: {' and '.join(sides)}{identifies}")
    return "\n".join(lines)


def _count_question(db: Database, user_id: Any) -> int:
    """Counts first and asks later, so many questions at once cannot pass the limit."""
    limit = get_settings().daily_questions
    try:
        with db.begin_nested():
            db.add(AssistantUse(user_id=user_id, day=datetime.now(UTC).date(), questions=0))
    except IntegrityError:
        pass  # Not the first question today.
    asked = _change_count(db, user_id, 1)
    if asked > limit:
        _change_count(db, user_id, -1)
        raise HTTPException(429, f"You can ask {limit} questions a day. Please come back tomorrow.")
    return limit - asked


def _change_count(db: Database, user_id: Any, by: int) -> int:
    asked = db.scalar(
        update(AssistantUse)
        .where(AssistantUse.user_id == user_id, AssistantUse.day == datetime.now(UTC).date())
        .values(questions=AssistantUse.questions + by)
        .returning(AssistantUse.questions)
    )
    db.commit()
    return asked or 0
