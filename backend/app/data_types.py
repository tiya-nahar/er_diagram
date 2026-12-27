"""Turns the free text a user types as a data type into a real PostgreSQL type."""

import re

# Each type with the largest value allowed for each number in its brackets.
_TYPES: dict[str, tuple[str, tuple[int, ...]]] = {
    **{
        name: (name.upper(), ())
        for name in (
            "smallint int integer bigint smallserial serial bigserial real money text boolean "
            "date timestamptz timetz interval uuid jsonb bytea inet"
        ).split()
    },
    "double precision": ("DOUBLE PRECISION", ()),
    "float": ("FLOAT", (53,)),
    "numeric": ("NUMERIC", (1000, 1000)),
    "decimal": ("DECIMAL", (1000, 1000)),
    "char": ("CHAR", (10_485_760,)),
    "character": ("CHAR", (10_485_760,)),
    "varchar": ("VARCHAR", (10_485_760,)),
    "character varying": ("VARCHAR", (10_485_760,)),
    "time": ("TIME", (6,)),
    "timestamp": ("TIMESTAMP", (6,)),
    # Names used by other databases, and everyday words.
    "bool": ("BOOLEAN", ()),
    "string": ("TEXT", ()),
    "tinytext": ("TEXT", ()),
    "mediumtext": ("TEXT", ()),
    "longtext": ("TEXT", ()),
    "nvarchar": ("VARCHAR", (10_485_760,)),
    "varchar2": ("VARCHAR", (10_485_760,)),
    "nchar": ("CHAR", (10_485_760,)),
    "tinyint": ("SMALLINT", ()),
    "mediumint": ("INTEGER", ()),
    # MySQL's unsigned numbers, as the SQL reader names them.
    "utinyint": ("SMALLINT", ()),
    "usmallint": ("INTEGER", ()),
    "umediumint": ("INTEGER", ()),
    "uint": ("BIGINT", ()),
    "ubigint": ("NUMERIC", (1000, 1000)),
    "number": ("NUMERIC", (1000, 1000)),
    "double": ("DOUBLE PRECISION", ()),
    "datetime": ("TIMESTAMP", (6,)),
    "blob": ("BYTEA", ()),
    # Plain JSON values cannot be compared, so they could not be used in a key.
    "json": ("JSONB", ()),
}

_PATTERN = re.compile(
    r"(?P<name>[a-z][a-z0-9 ]*?)"
    r"\s*(?:\(\s*(?P<first>\d+)\s*(?:,\s*(?P<second>\d+)\s*)?\))?"
    r"(?P<zone> with(?:out)? time zone)?"
)

_SERIAL = {"SMALLSERIAL": "SMALLINT", "SERIAL": "INTEGER", "BIGSERIAL": "BIGINT"}


def to_postgres(text: str) -> str | None:
    """
    Returns the PostgreSQL type, or None if the text is not a known type.

    Only types built from the list above are returned. User text is never copied
    into the SQL, so it cannot break it or smuggle in other commands.
    """
    match = _PATTERN.fullmatch(" ".join(text.lower().split()))
    if not match or match["name"] not in _TYPES:
        return None
    name, limits = _TYPES[match["name"]]
    zone = (match["zone"] or "").upper()
    if zone and name not in ("TIME", "TIMESTAMP"):
        return None

    # MySQL's INT(11) is only about display, so brackets are dropped where unused.
    numbers = [int(n) for n in (match["first"], match["second"]) if n][: len(limits)]
    lowest = 0 if name in ("TIME", "TIMESTAMP") else 1
    for index, (number, limit) in enumerate(zip(numbers, limits, strict=False)):
        if not (lowest if index == 0 else 0) <= number <= limit:
            return None
    return name + (f"({', '.join(map(str, numbers))})" if numbers else "") + zone


def for_reference(sql_type: str) -> str:
    """The type of a column that points at one of `sql_type`. Only the original counts up."""
    return _SERIAL.get(sql_type, sql_type)
