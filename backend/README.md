# GraphSentinel backend

FastAPI on Python 3.14 (tested). All data is in OrientDB, so start the database first: see [database/README.md](../database/README.md). Run the commands inside `backend`.

## Set up (once)

```powershell
python -m venv .venv
```

```powershell
.venv\Scripts\python -m pip install -r requirements-dev.txt
```

Create one demo login per role:

```powershell
.venv\Scripts\python -m app.seed_users
```

The logins are `admin@example.com`, `investigator@example.com` and `auditor@example.com`. All three use `DEMO_USER_PASSWORD` from the `.env` file in the project folder. To choose your own password (12 characters or more), run this command. It asks for the password without showing it, changes the three logins and updates `.env`:

```powershell
.venv\Scripts\python -m app.set_demo_password
```

## Run

```powershell
.venv\Scripts\python -m uvicorn app.main:create_app --factory --port 8000 --timeout-keep-alive 75
```

Interactive API page: http://localhost:8000/docs

Run the risk engine without the API (needs the [dataset](../database/seed/README.md)):

```powershell
.venv\Scripts\python -m app.run_risk_engine
```

## Test

```powershell
.venv\Scripts\python -m pytest
```

The tests build a temporary in-memory database, `graphsentinel_test`, from the real schema scripts and drop it afterwards. They do not open the real database, but the OrientDB server must be running. `tests/browser_server.py` serves the browser tests of the [frontend](../frontend/README.md) in the same way. To run two parts at once, give each its own database name in the `TEST_DATABASE` environment variable.

## Routes (`/api/v1`)

| Route | Who |
|---|---|
| `GET /health` | Everyone |
| `POST /auth/login` | Everyone, rate limited |
| `POST /auth/logout`, `GET /auth/me`, `POST /auth/password` | Signed-in users |
| `GET, POST /users`, `GET, PATCH /users/{id}` | Administrator |
| `GET /audit-events`, `/audit-events/types`, `/audit-events/report` (CSV) | Administrator, Auditor |
| `GET /customers`, `/customers/{id}`, `/customers/{id}/transactions` | Signed-in users |
| `GET /accounts`, `/accounts/{id}`, `/accounts/{id}/transactions`, `/accounts/{id}/activity` | Signed-in users |
| `GET /transactions`, `/transactions/{id}` | Signed-in users |
| `GET /dashboard`, `GET /search?q=` | Signed-in users |
| `GET /alerts`, `/alerts/{id}`, `/investigations`, `/investigations/{id}`, `/investigators` | Signed-in users |
| `PATCH /alerts/{id}` | Administrator, Investigator |
| `POST /investigations`, `PATCH /investigations/{id}`, `POST /investigations/{id}/notes`, `/evidence`, `/alerts` | Administrator, Investigator |
| `POST /graph/neighbourhood`, `GET /graph/path`, `/graph/search`, `/graph/totals` | Signed-in users |
| `GET /lab/queries`, `POST /lab/queries/{id}/run` | Signed-in users; each run is logged |
| `GET /benchmarks/latest` | Signed-in users |
| `GET /risk/rules` | Signed-in users |
| `PATCH /risk/rules/{id}`, `POST /risk/runs` | Administrator |

Every error has the form `{"error": {"code", "message", "fields"}}`.

## Structure

| Folder | Content |
|---|---|
| `app/api` | Routes, role checks |
| `app/services` | Business rules |
| `app/engines/risk` | The ten rules, scoring, storing a run |
| `app/repositories` | OrientDB SQL |
| `app/database` | REST client, connection pool, error translation |
| `app/core` | Settings, passwords, tokens, rate limit, error format |
| `app/schemas` | Request and response models |
