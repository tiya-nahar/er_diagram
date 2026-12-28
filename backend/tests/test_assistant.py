import json
from pathlib import Path

import httpx
import pytest

from app.assistant import ROUNDS, _connected_groups, describe
from app.assistant_steps import Step, StepError, StepReader
from app.design import Design
from app.settings import get_settings

SHARED = json.loads((Path(__file__).parent / "shared_design.json").read_text())["design"]
EMPTY = Design(name="Empty")

BANK = [
    {
        "action": "add_entity",
        "entity": "Customer",
        "attributes": [{"name": "Customer ID", "data_type": "INT"}],
        "key": ["customer id"],
    },
    {"action": "add_entity", "entity": "Card", "weak": True, "attributes": [{"name": "No"}],
     "key": ["No"]},
    {
        "action": "add_relationship",
        "relationship": "Owns",
        "first_entity": "Customer",
        "second_entity": "Card",
        "first_count": "1",
        "second_count": "N",
        "identifies": "Card",
    },
]


def read(steps, design=EMPTY):
    reader = StepReader(design)
    for step in steps:
        reader.read(Step.model_validate(step))
    return reader


@pytest.fixture
def gemini(monkeypatch):
    """Stands in for Gemini and gives these answers in turn."""
    monkeypatch.setattr(get_settings(), "gemini_api_key", "test")
    answers, asked = [], []

    def post(_url, json, **_):
        asked.append(json)
        answer = answers.pop(0)
        if isinstance(answer, int):
            return httpx.Response(answer)
        body = {"candidates": [{"content": {"parts": [{"text": answer}]}}]}
        return httpx.Response(200, json=body)

    monkeypatch.setattr("app.assistant.httpx.post", post)
    return answers, asked


def ask(client, message="Make a bank"):
    return client.post("/api/assistant", json={"message": message, "design": SHARED})


def test_steps_become_operations():
    reader = read(BANK)
    assert [o["type"] for o in reader.operations] == [
        "createEntity", "addAttribute", "defineKey",
        "createEntity", "addAttribute", "defineKey",
        "createRelationship", "assignOwner",
    ]
    owner, weak = reader.operations[6]["participants"]
    assert (owner["multiplicity"], weak["participation"]) == ("1", "total")
    assert reader.changes[0] == "Add entity Customer: Customer ID (key)"
    assert reader.changes[-1] == "Connect Customer and Card: Owns (1 : N)"


def test_adds_a_key_the_ai_forgot_to_list():
    reader = read([{"action": "add_entity", "entity": "Item", "key": ["item_id"]}])
    assert reader.changes == ["Add entity Item: item_id (key)"]


def test_deleting_what_went_with_an_entity_is_fine():
    entity = {"action": "delete_entity", "entity": "Card"}
    relationship = {"action": "delete_relationship", "relationship": "Owns"}
    assert read([*BANK, entity, relationship]).changes[-1].startswith("Delete Card")


def test_an_entity_with_its_own_key_gets_no_owner():
    reader = read([*BANK[:1], {**BANK[1], "weak": False}, BANK[2]])
    assert "assignOwner" not in [o["type"] for o in reader.operations]


def test_later_steps_know_the_new_names():
    rename = {"action": "rename_entity", "entity": "Customer", "new_name": "Client"}
    delete = {"action": "delete_entity", "entity": "Client"}
    reader = read([*BANK, rename, delete])
    assert not reader.relationships and list(reader.entities) == ["card"]


@pytest.mark.parametrize(
    "step",
    [
        {"action": "delete_entity", "entity": "Nobody"},
        {"action": "add_entity", "entity": "customer"},
        {"action": "add_entity"},
        {"action": "set_key", "entity": "Customer", "key": ["Nothing"]},
        {"action": "add_attributes", "entity": "Customer", "attributes": [
            {"name": "City", "part_of": "Customer ID"}]},
        {"action": "add_relationship", "relationship": "Knows", "first_entity": "Customer",
         "second_entity": "Customer", "first_count": "N", "second_count": "N"},
        {"action": "change_relationship", "relationship": "Owns"},
    ],
)
def test_refuses_steps_that_do_not_fit(step):
    with pytest.raises(StepError):
        read([*BANK, step])


def test_describes_every_entity_without_ids():
    text = describe(Design.model_validate(SHARED))
    assert all(entity["name"] in text for entity in SHARED["entities"])
    assert "relationship " in text


def test_proposes_and_counts(client, gemini):
    answers, asked = gemini
    answers.append(json.dumps({"request": "change", "reply": "A bank.", "steps": BANK}))
    answer = ask(client).json()
    assert answer["reply"] == "A bank."
    assert len(answer["changes"]) == 3 and len(answer["operations"]) == 8
    assert answer["questions_left"] == get_settings().daily_questions - 1
    assert "Employee" in asked[0]["contents"][-1]["parts"][0]["text"]


def test_names_only_an_untitled_design(client, gemini):
    answers, _ = gemini
    answers += [json.dumps({"request": "change", "reply": "", "title": "Bank", "steps": BANK})] * 2
    assert ask(client).json()["operations"][0]["type"] == "createEntity"
    body = {"message": "Make a bank", "design": {"name": "Untitled design"}}
    operations = client.post("/api/assistant", json=body).json()["operations"]
    assert operations[0] == {"type": "renameModel", "name": "Bank"}


def test_a_whole_topic_is_completed(client, gemini):
    answers, asked = gemini
    body = {"message": "Make a bank, 2 attributes each", "design": {"name": "Bank"}}
    first = {"request": "whole_topic", "min_entities": 2, "min_attributes": 2, "reply": "Bank"}
    name = {"name": "Name"}
    more = [
        {"action": "add_attributes", "entity": "Customer", "attributes": [name]},
        {"action": "add_attributes", "entity": "Nobody", "attributes": [name]},
        {"action": "add_attributes", "entity": "Card", "attributes": [name]},
    ]
    answers += [
        json.dumps({**first, "steps": BANK}),
        json.dumps({"request": "change", "reply": "Added", "steps": more}),
    ]
    answer = client.post("/api/assistant", json=body).json()
    assert "Customer (1 more), Card (1 more)" in asked[1]["contents"][-1]["parts"][0]["text"]
    assert answer["reply"] == "Bank" and len(answer["changes"]) == 5

    # What it has is kept when asking for more goes wrong.
    answers += [json.dumps({**first, "steps": BANK}), "not json", "not json"]
    assert len(client.post("/api/assistant", json=body).json()["changes"]) == 3


def test_finds_parts_that_are_cut_off():
    def entity(name):
        return {"action": "add_entity", "entity": name}

    def link(first, second):
        return {"action": "add_relationship", "relationship": f"{first}{second}",
                "first_entity": first, "second_entity": second,
                "first_count": "1", "second_count": "N"}

    steps = [*map(entity, "ABCDE"), link("A", "B"), link("C", "D"), link("D", "E")]
    groups = _connected_groups(read(steps))
    assert [sorted(group) for group in groups] == [["C", "D", "E"], ["A", "B"]]
    assert len(_connected_groups(read([*steps, link("B", "C")]))) == 1


def test_gets_a_chance_to_correct_itself(client, gemini):
    answers, asked = gemini
    steps = [{"action": "delete_entity", "entity": "Nobody"}]
    bad = json.dumps({"request": "change", "reply": "", "steps": steps})
    answers += [bad, json.dumps({"request": "change", "reply": "Sorry."})]
    assert ask(client).json()["reply"] == "Sorry."
    assert 'no entity named "Nobody"' in asked[1]["contents"][-1]["parts"][0]["text"]
    answers += [bad, "not json", "not json"]
    assert ask(client).status_code == 502


def test_daily_limit_counts_only_answers(client, gemini, monkeypatch):
    monkeypatch.setattr(get_settings(), "daily_questions", 1)
    answers, _ = gemini
    busy = [503] * ROUNDS * len(get_settings().gemini_models)
    answers += [*busy, json.dumps({"request": "change", "reply": "Yes."})]
    assert [ask(client).status_code for _ in range(3)] == [503, 200, 429]


def test_asks_the_next_model_when_one_is_busy(client, gemini):
    answers, asked = gemini
    answers += [503, 429, json.dumps({"request": "change", "reply": "Yes."})]
    assert ask(client).json()["reply"] == "Yes."
    assert len(asked) == 3


def test_needs_a_login(new_client, gemini):
    assert ask(new_client()).status_code == 401
