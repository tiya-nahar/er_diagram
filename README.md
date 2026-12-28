# ER Genie

Describe a database in a form and get its ER diagram, a check for mistakes and the PostgreSQL code. Or paste existing SQL and get the diagram back.

![A shopping database drawn as a Chen diagram in ER Genie](docs/canvas.png)

## What it does

- **Form and canvas.** Both edit the same design, so they never disagree.
- **Chen and Crow's Foot.** Switch at any time, and download the diagram as PNG or PDF.
- **Design check.** Finds problems such as a missing primary key and opens the place to fix each one.
- **SQL export and import.** A Python service writes PostgreSQL from a design and reads `CREATE TABLE` commands back into one. It never runs the SQL.
- **Private by default.** Designs are saved in the visitor's own browser. The server receives a design only to turn it into SQL and does not store it.

## Built with

| Part | Tools |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, React Flow, Zustand |
| Backend | Python, FastAPI, Pydantic, sqlglot |
| Tests | Vitest, pytest |

## Run it

You need Node.js 22 and Python 3.13.

```
npm install
npm run dev
```

The app is then at http://localhost:5173. The SQL pages also need the Python service; [backend/README.md](backend/README.md) explains how to start it and how it works.

## Check it

```
npm test
npm run lint
npm run build
```

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/model` | The design itself, the changes allowed on it and the design check |
| `src/diagram` | Turns a design into Chen or Crow's Foot shapes, and into an image |
| `src/store` | The open design, undo, and saving in the browser |
| `src/pages` | Landing page, dashboard and examples |
| `src/components/design` | The form, canvas, SQL and check views |
| `backend/app` | The Python service |

Every change, whether from the form, the canvas or an SQL import, is a small operation checked by the same rules in `src/model/operations.ts`. Diagrams, foreign keys and SQL are worked out from the design and never stored separately.

## License

See [LICENSE](LICENSE).
