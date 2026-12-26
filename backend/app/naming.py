"""Turns names people write into names PostgreSQL accepts."""

import re
from collections.abc import Iterable

# PostgreSQL cuts longer names off, which could make two of them the same.
MAX_BYTES = 63

# Words PostgreSQL does not accept as a plain table or column name.
RESERVED = frozenset(
    """
    all analyse analyze and any array as asc asymmetric authorization binary both case cast
    check collate collation column concurrently constraint create cross current_catalog
    current_date current_role current_schema current_time current_timestamp current_user
    default deferrable desc distinct do else end except false fetch for foreign freeze from
    full grant group having ilike in initially inner intersect into is isnull join lateral
    leading left like limit localtime localtimestamp natural not notnull null offset on only
    or order outer overlaps placing primary references returning right select session_user
    similar some symmetric system_user table tablesample then to trailing true union unique
    user using variadic verbose when where window with
    """.split()
)


def _cut(name: str, max_bytes: int = MAX_BYTES) -> str:
    return name.encode()[:max_bytes].decode(errors="ignore")


def snake_case(name: str) -> str:
    """ "Student ID", "StudentID" and "student-id" all become "student_id"."""
    words = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", "_", name)
    return _cut(re.sub(r"[\W_]+", "_", words).strip("_").lower()) or "unnamed"


def claim(options: Iterable[str], taken: set[str]) -> str:
    """Returns the first free option, numbering the first one if none is free."""
    names = [_cut(option) for option in options]
    free = next((name for name in names if name not in taken), None)
    number = 2
    while free is None:
        suffix = f"_{number}"
        numbered = _cut(names[0], MAX_BYTES - len(suffix)) + suffix
        if numbered not in taken:
            free = numbered
        number += 1
    taken.add(free)
    return free


def quote(name: str) -> str:
    """Adds quotes only where PostgreSQL needs them."""
    if re.fullmatch(r"[a-z_][a-z0-9_]*", name) and name not in RESERVED:
        return name
    return '"' + name.replace('"', '""') + '"'
