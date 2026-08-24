# TaskFlow API

A small internal task tracker used by a team to create, assign, and complete tasks.

## Setup

```bash
npm install
npm start
```

The server runs on `http://localhost:3000`. On first run it seeds a working
database file at `data/db.json` from `data/seed.json`.

To reset the database back to its original seed state at any point:

```bash
npm run reset
```

## API Overview

| Method | Route | Description |
|---|---|---|
| GET | `/tasks?page=1&pageSize=5` | List tasks, paginated |
| GET | `/tasks?dueFrom=2026-08-01&dueTo=2026-08-31` | List tasks filtered by due date |
| GET | `/tasks/:id` | Get a single task |
| POST | `/tasks` | Create a task (`title`, optional `assigneeId`, `dueDate`) |
| PATCH | `/tasks/:id/complete` | Mark a task complete (notifies the assignee) |
| DELETE | `/tasks/:id` | Delete a task |
| GET | `/users` | List users |

## Filtering by due date

`GET /tasks` takes two optional query parameters:

| Parameter | Format | Meaning |
|---|---|---|
| `dueFrom` | `YYYY-MM-DD` | Only tasks due on or after this date |
| `dueTo` | `YYYY-MM-DD` | Only tasks due on or before this date |

Both ends are **inclusive**, and either can be used on its own for an open ended
range. Sending neither behaves exactly as it did before filtering existed.

```bash
# everything due in August
GET /tasks?dueFrom=2026-08-01&dueTo=2026-08-31

# everything due on or after the 25th
GET /tasks?dueFrom=2026-08-25

# everything due on one specific day
GET /tasks?dueFrom=2026-08-20&dueTo=2026-08-20
```

Things worth knowing:

- **Tasks with `dueDate: null` are never returned by a date filter**, even one
  covering every possible date. A task with no due date is not due on any date.
  They still appear when no filter is applied.
- **An invalid date returns `400`**, it is not ignored. A filter that quietly
  drops input it did not understand returns a full list the caller believes was
  filtered.
- **`total` counts matches, not all tasks**, so page counts stay correct.
- Filtering happens before pagination.
- The API has no idea what "today" is. Callers send explicit dates, so the
  result never depends on the server's clock or timezone.

`POST /tasks` also validates `dueDate` now. It must be `YYYY-MM-DD`, `null`, or
left out entirely. Anything else returns `400`.

## Data model

**Task**: `{ id, title, assigneeId (nullable), completed, dueDate (nullable) }`
**User**: `{ id, name }`

Note that `assigneeId` can be `null` — some tasks are unassigned.

## Recent bug reports from users
look at bug-reports.txt

