# GraphSentinel frontend

Next.js, TypeScript and Tailwind CSS. It shows data from the backend and holds no credentials. Start OrientDB and the backend first: see [database/README.md](../database/README.md) and [backend/README.md](../backend/README.md). Run the commands inside `frontend`.

## Set up (once)

Needs Node.js 20.9 or later (tested with 22.17).

```powershell
npm install
```

## Run

```powershell
npm run build
```

```powershell
npm run start
```

Open http://localhost:3000 and sign in with a demo login from [backend/README.md](../backend/README.md). While changing the code, use `npm run dev` instead.

If the backend is not at `http://127.0.0.1:8000`, set the environment variable `BACKEND_URL` before starting. No new build is needed.

## Test

| Command | Checks |
|---|---|
| `npm run typecheck` | Types |
| `npm test` | Formatting, filters, safe redirects, error messages, components, graph calculations and export, money trail |
| `npm run e2e` | Sign-in, navigation, dashboard, search, filters, the case workflow, alerts, users, rules, role limits, the graph explorer, every Lab query, and accessibility and width of every page, in Chrome |

The browser tests need Chrome, a finished `npm run build` and a running OrientDB server. They load the full dataset into a temporary in-memory database, start their own servers on ports 8010 and 3010, and drop the database afterwards. The real database is not opened. Allow five minutes.

## Pages

| Address | Shows | Who changes something here |
|---|---|---|
| `/` | Figures as a sentence, the next alerts to review, activity, risk levels, recent cases | |
| `/alerts`, `/alerts/{id}` | The list beside the chosen alert (keys J and K), its money trail, the rule behind it | Administrator, Investigator |
| `/cases`, `/cases/{id}` | Investigations: status, assignment, evidence, notes, timeline, involved records | Administrator, Investigator |
| `/graph` | Graph explorer: surroundings of a record, path between two, statistics, export | Administrator, Investigator: add a view to a case |
| `/lab` | Database Intelligence Lab: twelve prepared OrientDB queries with time, plan and explanation | |
| `/benchmarks` | The stored measurement as charts and tables | |
| `/customers`, `/customers/{id}` | Profile, score explained, connections, history | |
| `/accounts`, `/accounts/{id}` | Balance as a sum, activity, connected accounts, history | |
| `/transactions`, `/transactions/{id}` | Money flow, score explained, linked transactions | |
| `/rules` | The ten risk rules; start the risk engine | Administrator |
| `/audit` | Audit log and CSV report (Administrator, Auditor) | |
| `/users` | Logins and roles (Administrator) | Administrator |
| `/profile` | Own account | Everyone: own password |

The menu and buttons follow the role, but only for clarity. The backend checks every request itself.

## Structure

| Folder | Content |
|---|---|
| `app` | Pages, layout, design tokens (`globals.css`) |
| `proxy.ts` | Passes `/api` to the backend, so the browser talks to one address |
| `features` | The content of each page: `dashboard`, `records`, `risk`, `cases`, `graph`, `lab`, `benchmarks`, `admin` |
| `components/ui` | Buttons, tables, dialogs, charts, states |
| `components/shell` | Menu, search (Ctrl+K), new alerts, profile menu |
| `hooks`, `lib` | Data access, filters in the address, formatting, types |
| `tests`, `e2e` | Unit tests and browser tests |

## Design rules

The idea and its sources are in [DESIGN_REFERENCES.md](../docs/DESIGN_REFERENCES.md).

- Green means "you can act on this". Red, orange and yellow mean risk, always with a word beside the colour; low risk is grey. In a money trail, red marks the money that returns.
- In the graph, shape and icon tell the record type and the line style tells the relationship. Only the risk colours colour a border.
- Light is the default; the profile menu switches to dark.
- Tables and filters adapt to the space they have, not to the size of the screen.
- Filters, sorting and page numbers live in the address, so a view can be bookmarked and shared.
- All times are in UTC.
