"""The ER Genie API. Run it with: uvicorn app.main:app --reload"""

from fastapi import FastAPI
from pydantic import BaseModel

from app.design import Design
from app.postgres import export_sql

app = FastAPI(title="ER Genie API")


class SqlExport(BaseModel):
    sql: str
    notes: list[str]


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/sql/export")
def create_sql_export(design: Design) -> SqlExport:
    """Writes a design as PostgreSQL. Nothing is stored or changed."""
    sql, notes = export_sql(design)
    return SqlExport(sql=sql, notes=notes)
