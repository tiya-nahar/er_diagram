# ER Genie backend

A FastAPI service that turns a design into PostgreSQL (the **SQL** page) and SQL
back into a design (**Import SQL**). It also keeps accounts and their designs, and
runs the AI assistant.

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

Accounts and the assistant need a `.env` file in this folder. Without it, everything
else still works. The file is secret and never committed:

```
DATABASE_URL=postgresql://...
GEMINI_API_KEY=...
```

The tables are created on the first request.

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

## Accounts and saved designs

| File | What it does |
| --- | --- |
| `app/settings.py` | Reads `.env` and holds the limits |
| `app/database.py` | The tables, and one session per request |
| `app/accounts.py` | Register, log in, log out, delete the account |
| `app/saved_designs.py` | Keeps designs; refuses to overwrite a version the browser has not seen |

Passwords are hashed with Argon2. The login cookie holds a random token that scripts
cannot read, and the database only has its hash. The browser works on its own copy and
syncs it (`src/store/planSync.ts`), so designing never waits for the server.

## The AI assistant

| File | What it does |
| --- | --- |
| `app/assistant.py` | Asks Gemini, checks that the answer is complete and counts questions |
| `app/assistant_steps.py` | Turns the AI's steps, which use names, into the app's own operations |

The AI never writes SQL and never changes a design. It proposes steps, Python refuses
those that do not fit, and the frontend applies them only when the user accepts.

## Rules shared with the frontend

Foreign keys follow the same rules as the diagram (`src/model/references.ts`).
Both sides are tested with `tests/shared_design.json`; change them together.
