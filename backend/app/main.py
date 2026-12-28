"""The ER Genie API. Run it with: uvicorn app.main:app --reload"""

from typing import Any

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from app import accounts, assistant, saved_designs
from app.design import Design
from app.import_design import import_sql
from app.postgres import export_sql
from app.sql_reader import UnreadableSql

app = FastAPI(title="ER Genie API")
app.include_router(accounts.router)
app.include_router(saved_designs.router)
app.include_router(assistant.router)


class SqlExport(BaseModel):
    sql: str
    notes: list[str]


class SqlSource(BaseModel):
    """A source of SQL to be imported."""

    sql: str = Field(max_length=500_000)


class SqlImport(BaseModel):
    # Changes for the frontend to check and apply, as in src/model/operations.ts.
    operations: list[dict[str, Any]]
    notes: list[str]


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/sql/export")
def create_sql_export(design: Design) -> SqlExport:
    """Writes a design as PostgreSQL. Nothing is stored or changed."""
    sql, notes = export_sql(design)
    return SqlExport(sql=sql, notes=notes)


@app.post("/api/sql/import")
def create_sql_import(source: SqlSource) -> SqlImport:
    """Reads SQL as a proposed design. The SQL is never run."""
    try:
        operations, notes = import_sql(source.sql)
    except UnreadableSql as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    return SqlImport(operations=operations, notes=notes)
