"""Reads CREATE TABLE commands into the same tables the export writes."""

import re

import sqlglot
from sqlglot import exp
from sqlglot.errors import SqlglotError

from app.data_types import to_postgres
from app.tables import Column, Table, TableForeignKey

_COUNTING = {"SMALLINT": "SMALLSERIAL", "INT": "SERIAL", "INTEGER": "SERIAL", "BIGINT": "BIGSERIAL"}


class UnreadableSql(Exception):
    """The text is not SQL we can read. The message is meant for the user."""


def read_tables(sql: str) -> tuple[list[Table], list[str]]:
    """Returns the tables in the SQL and notes about what was not used."""
    reader = _Reader()
    for statement in _parse(_without_data(sql)):
        if statement is not None:
            reader.read(statement)
    if not reader.tables:
        raise UnreadableSql("No CREATE TABLE command was found in this SQL.")
    reader.link()
    return list(reader.tables.values()), reader.notes()


def _without_data(sql: str) -> str:
    """Drops what PostgreSQL backups contain besides SQL: rows and commands like \\connect."""
    sql = re.sub(r"^COPY .*? FROM stdin;.*?^\\\.$", "", sql, flags=re.M | re.S)
    return re.sub(r"^\\.*$", "", sql, flags=re.M)


def _parse(sql: str) -> list[exp.Expression | None]:
    dialects = ["postgres", "mysql", "tsql"]
    if re.search(r"`|\bAUTO_INCREMENT\b|\bENGINE\s*=", sql, re.I):
        dialects.sort(key=lambda dialect: dialect != "mysql")

    problem = "The SQL could not be read. Check that it is complete."
    for dialect in dialects:
        try:
            return sqlglot.parse(sql, dialect=dialect)
        except (SqlglotError, RecursionError) as error:
            # The likeliest dialect gives the most useful message.
            details = getattr(error, "errors", None)
            if dialect == dialects[0] and details and details[0].get("line"):
                problem = f"The SQL could not be read. Look near line {details[0]['line']}."
    raise UnreadableSql(problem)


class _Reader:
    def __init__(self) -> None:
        # SQL ignores upper and lower case in names, so the keys are lower case.
        self.tables: dict[str, Table] = {}
        self.skipped = 0
        self.has_rules = False
        self.problems: list[str] = []

    def notes(self) -> list[str]:
        notes = list(self.problems)
        if self.has_rules:
            notes.append("DEFAULT and CHECK rules are not part of a design, so they were left out.")
        if self.skipped:
            commands = (
                "1 other command was"
                if self.skipped == 1
                else f"{self.skipped} other commands were"
            )
            notes.append(f"Only tables are imported, so {commands} skipped.")
        return notes

    def read(self, statement: exp.Expression) -> None:
        schema = statement.this
        if (
            isinstance(statement, exp.Create)
            and statement.kind == "TABLE"
            and isinstance(schema, exp.Schema)
        ):
            name = schema.this.name
            if name.lower() in self.tables:
                self.problems.append(f'"{name}" is created twice. Only the first one was used.')
                return
            table = self.tables[name.lower()] = Table(name)
            for part in schema.expressions:
                self.read_part(table, part)
        elif isinstance(statement, exp.Alter) and statement.this.name.lower() in self.tables:
            table = self.tables[statement.this.name.lower()]
            for action in statement.args.get("actions") or []:
                parts = action.expressions if isinstance(action, exp.AddConstraint) else [action]
                for part in parts:
                    self.read_part(table, part)
        else:
            self.skipped += 1

    def read_part(self, table: Table, part: exp.Expression) -> None:
        if isinstance(part, exp.ColumnDef):
            self.read_column(table, part)
        elif isinstance(part, exp.Constraint):
            for rule in part.expressions:
                self.read_part(table, rule)
        elif isinstance(part, exp.PrimaryKey):
            table.primary_key = [column.name for column in part.expressions]
        elif isinstance(part, exp.UniqueColumnConstraint) and part.this:
            table.unique.append([column.name for column in part.this.expressions])
        elif isinstance(part, exp.ForeignKey):
            columns = [column.name for column in part.expressions]
            self.add_foreign_key(table, columns, part.args.get("reference"))
        elif isinstance(part, exp.CheckColumnConstraint):
            self.has_rules = True

    def read_column(self, table: Table, definition: exp.ColumnDef) -> None:
        name = definition.name
        text = definition.kind.sql("postgres") if definition.kind else ""
        column = Column(name, to_postgres(text) or text)
        table.columns.append(column)

        for constraint in definition.args.get("constraints") or []:
            rule = constraint.kind
            if isinstance(rule, exp.PrimaryKeyColumnConstraint):
                table.primary_key = [name]
            elif isinstance(rule, exp.NotNullColumnConstraint):
                column.required = not rule.args.get("allow_null")
            elif isinstance(rule, exp.UniqueColumnConstraint):
                table.unique.append([name])
            elif isinstance(rule, exp.Reference):
                self.add_foreign_key(table, [name], rule)
            elif isinstance(
                rule, (exp.AutoIncrementColumnConstraint, exp.GeneratedAsIdentityColumnConstraint)
            ):
                column.type = _COUNTING.get(column.type, column.type)
            elif isinstance(rule, (exp.DefaultColumnConstraint, exp.CheckColumnConstraint)):
                self.has_rules = True

    def add_foreign_key(
        self, table: Table, columns: list[str], reference: exp.Reference | None
    ) -> None:
        if reference is None:
            return
        target = reference.this
        named = target.expressions if isinstance(target, exp.Schema) else []
        table_name = target.this.name if isinstance(target, exp.Schema) else target.name
        table.foreign_keys.append(TableForeignKey(columns, table_name, [c.name for c in named]))

    def link(self) -> None:
        """Checks keys against the tables, now that all of them are known."""
        for table in self.tables.values():
            names = {column.name.lower(): column.name for column in table.columns}

            def real(columns: list[str], names: dict[str, str] = names) -> list[str] | None:
                """The names as the columns spell them, or None if one does not exist."""
                found = [names.get(column.lower()) for column in columns]
                return None if None in found else list(dict.fromkeys(found))

            table.primary_key = real(table.primary_key) or []
            table.unique = [columns for unique in table.unique if (columns := real(unique))]
            foreign_keys = []
            for foreign_key in table.foreign_keys:
                target = self.tables.get(foreign_key.target.lower())
                columns = real(foreign_key.columns)
                if target is None or not columns:
                    self.problems.append(
                        f'"{table.name}" points at "{foreign_key.target}", '
                        "which is not in this SQL, so that link was left out."
                    )
                    continue
                foreign_key.columns, foreign_key.target = columns, target.name
                foreign_keys.append(foreign_key)
            table.foreign_keys = foreign_keys
