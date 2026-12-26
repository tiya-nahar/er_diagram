# ER Genie backend

A FastAPI service that turns a design into PostgreSQL. The frontend sends the
design to it when you open the **SQL** page.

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

Foreign keys follow the same rules as the diagram (`src/model/references.ts`).
Both sides are tested with `tests/shared_design.json`; change them together.
