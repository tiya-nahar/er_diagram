"""Writes tables as PostgreSQL commands."""

from app.design import Design
from app.naming import quote
from app.tables import Table, TableForeignKey, build_tables


def export_sql(design: Design) -> tuple[str, list[str]]:
    """Returns the SQL and notes about it. The same design always gives the same SQL."""
    tables, notes = build_tables(design)
    title = " ".join(design.name.split())
    blocks = [f"-- {title}\n-- PostgreSQL"]

    # A foreign key needs its target to exist, so targets come first. Tables that
    # point at each other get the missing foreign key at the end.
    remaining = list(tables)
    created: set[str] = set()
    later: list[str] = []
    while remaining:
        table = next((t for t in remaining if _is_ready(t, created)), remaining[0])
        remaining.remove(table)
        created.add(table.name)
        blocks.append(_create_table(table, created))
        later += [
            f"ALTER TABLE {quote(table.name)}\n    ADD {_foreign_key(fk)};"
            for fk in table.foreign_keys
            if fk.target not in created
        ]
    return "\n\n".join(blocks + later) + "\n", notes


def _is_ready(table: Table, created: set[str]) -> bool:
    return all(fk.target in created or fk.target == table.name for fk in table.foreign_keys)


def _create_table(table: Table, created: set[str]) -> str:
    lines = []
    for column in table.columns:
        # A primary key is always required, so saying it again adds nothing.
        needs_not_null = column.required and column.name not in table.primary_key
        lines.append(f"{quote(column.name)} {column.type}{' NOT NULL' if needs_not_null else ''}")
    if table.primary_key:
        lines.append(f"PRIMARY KEY ({_names(table.primary_key)})")
    lines += [f"UNIQUE ({_names(columns)})" for columns in table.unique]
    lines += [_foreign_key(fk) for fk in table.foreign_keys if fk.target in created]

    if not lines:
        return f"CREATE TABLE {quote(table.name)} ();"
    body = ",\n".join(f"    {line}" for line in lines)
    return f"CREATE TABLE {quote(table.name)} (\n{body}\n);"


def _foreign_key(foreign_key: TableForeignKey) -> str:
    cascade = " ON DELETE CASCADE" if foreign_key.cascade else ""
    return (
        f"FOREIGN KEY ({_names(foreign_key.columns)}) "
        f"REFERENCES {quote(foreign_key.target)} ({_names(foreign_key.target_columns)}){cascade}"
    )


def _names(names: list[str]) -> str:
    return ", ".join(map(quote, names))
