# ER Genie backend

A FastAPI service that turns a design into PostgreSQL (the **SQL** page) and SQL
back into a design (**My designs**, then **Import from SQL**).

## Run it (Windows)

Once, from the `backend` folder:

```
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
```

Every time, in a second terminal next to `npm run dev`:

```
.venv\Scripts\python -m uvicorn app.main:app --reload
```

The API documentation is then at http://localhost:8000/docs.

On macOS or Linux, use `.venv/bin/python` instead of `.venv\Scripts\python`.

## Check it

```
.venv\Scripts\python -m pytest
.venv\Scripts\python -m ruff check .
```

## How a design becomes SQL

| File | What it does |
| --- | --- |
| `app/design.py` | Reads the design and rejects broken references |
| `app/tables.py` | Turns entities and relationships into tables and foreign keys |
| `app/data_types.py` | Turns typed text such as `int(11)` into a PostgreSQL type |
| `app/naming.py` | Turns names such as `Student ID` into `student_id` |
| `app/postgres.py` | Orders the tables and writes the SQL |
| `app/main.py` | The API |

## How SQL becomes a design

| File | What it does |
| --- | --- |
| `app/sql_reader.py` | Reads `CREATE TABLE` commands into tables, using sqlglot |
| `app/import_design.py` | Decides what each table stands for and proposes a design |

The answer is a list of changes. The frontend shows them and applies them only
when the user accepts. The SQL is never run.

Foreign keys follow the same rules as the diagram (`src/model/references.ts`).
Both sides are tested with `tests/shared_design.json`; change them together.
