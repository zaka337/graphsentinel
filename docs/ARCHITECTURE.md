# Architecture

Status: everything here is built.

```mermaid
flowchart TB
    subgraph P["Presentation: Next.js, port 3000"]
        UI["Pages and components"]
        CY["Cytoscape.js graph explorer"]
    end
    subgraph A["Application: FastAPI, port 8000"]
        API["API routes, validation, JWT, role checks"]
        SVC["Services: graph, cases, alerts, reports"]
        RISK["Risk engine"]
        REPO["Repositories: OrientDB SQL"]
        DBC["OrientDB REST client"]
    end
    subgraph D["Data: OrientDB 3.2.58, port 2480, localhost only"]
        G[("Graph: vertices and edges")]
        DOC[("Documents: users, audit, assessments")]
    end
    STUDIO["OrientDB Studio, administrator only"]
    UI --> API
    CY --> API
    API --> SVC
    SVC --> RISK
    SVC --> REPO
    RISK --> REPO
    REPO --> DBC
    DBC -->|"HTTP and JSON, gs_app or gs_reader"| G
    DBC --> DOC
    STUDIO --> G
```

## Layer rules

| Layer | Does | Never does |
|---|---|---|
| Frontend | Displays data, collects input, hides what a role cannot use | Talks to OrientDB, holds credentials, decides permissions |
| Backend | Authenticates, authorises, validates, runs business logic, writes audit events | Builds SQL from user text, stores data elsewhere |
| OrientDB | Stores everything, enforces types, constraints and uniqueness, traverses the graph | Is reachable from another machine |

SQL stays visible in the repository modules. There is no ORM.

## Browser to backend

The browser talks only to the Next.js server. `frontend/proxy.ts` passes `/api` on to the backend, so the session cookie can stay `HttpOnly` and `SameSite=Strict`, and scripts on the page cannot read it. A content security policy blocks code from other sites. The backend therefore sees every browser under the address of the Next.js server: the sign-in limit per address is shared by all of them, while the limit per account is not affected.

## Cases and alerts

- A case moves from OPEN to UNDER_REVIEW, then to ESCALATED or RESOLVED, and ends at CLOSED. RESOLVED needs a written outcome and can go back to review; CLOSED is final.
- Alerts in a case follow its status. Only an alert without a case can be reviewed or resolved on its own.
- Each change and its audit event are written in one database transaction. A lock keeps two requests from changing cases at once; it covers one server process.
- Users with the role Investigator have an `Investigator` vertex, so an assignment is an edge in the graph.

## Graph explorer

| Question | OrientDB | Limits |
|---|---|---|
| What surrounds a record? | `TRAVERSE both() ... STRATEGY BREADTH_FIRST`, restricted to the chosen record types | 4 steps, 150 records at a time (300 through the API), 600 in the view |
| How are two records connected? | `shortestPath()` over all, money, or identity relationships | 12 steps |
| Expand a record | The same as the first, one step deep | As above |

- Breadth-first order means that a cut-off graph lacks the farthest records, never the nearest. The page says when it was cut.
- When a record is expanded, the browser sends the record ids it already shows. The answer holds only new records, plus the edges that link them to what is on screen.
- Paths ignore `ASSIGNED_TO`: two cases are not related because one person works on both.
- Positions, hiding and statistics are computed in the browser from what is shown. The address holds the question, not the later expansions, so a shared or saved link reopens the starting view.
- Investigators can add a view to a case. This stores a written summary and the link as evidence.

## Database Intelligence Lab

The twelve queries are constants in `backend/app/repositories/lab.py`. A user picks one and fills in values. The backend checks each value (whole number within limits, or an id made of letters, digits and hyphens), binds it as a parameter and runs the query as `gs_reader`. The one exception is the depth of TRAVERSE, which OrientDB does not accept as a parameter: a checked number from 1 to 4 is written into the text. Each run is recorded in the audit log.

Execution time is measured in the backend and includes the HTTP request. The plan comes from an extra run with PROFILE.

## Database accounts

| Account | Role | Used by |
|---|---|---|
| `root` (server) | all | Setup scripts and Studio only |
| `admin` | admin | Schema changes and maintenance |
| `gs_app` | writer | Backend. Tested: cannot change the schema, roles or its own rights, read `OUser`, alter or delete audit events, or rewrite past payments and delete evidence |
| `gs_reader` | reader | Database Intelligence Lab. Tested: cannot insert, change or delete, and sees no logins or sessions |

Running the Lab through `gs_reader` means the database itself refuses a write, even if the application had a bug.

Application roles (Administrator, Investigator, Auditor) are separate: they are stored in `ApplicationUser` and checked by the backend on every request.

## Sign-in and sessions

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as FastAPI
    participant O as OrientDB
    B->>A: POST /auth/login
    A->>A: Count the attempt, check the Argon2id hash
    A->>O: One transaction: UserSession, lastLogin, AuditEvent
    A-->>B: Signed JWT in an HttpOnly, SameSite=Strict cookie
    B->>A: Any later request
    A->>A: Check signature and expiry
    A->>O: Session not revoked, user active? Read the current role
    A-->>B: Data, 401 or 403
```

- The JWT holds only a session id. Role and status come from the database on every request, so logout, deactivation and role changes apply at once. The cost is one extra indexed query per request.
- Sign-in allows 5 attempts per account and address, and 30 per address, in 15 minutes. Counters are in memory: they cover one server process and reset on restart.
- A changed user and its audit event are written in one transaction, so neither exists without the other.
- Outside localhost the site needs HTTPS and `COOKIE_SECURE=true`.

## Risk engine

```mermaid
flowchart LR
    R[("RiskRule: points, limits")] --> D
    G[("Graph")] --> D["Detect: 10 rules"] --> S["Score customers, accounts, transactions"] --> T["Store in one transaction"]
    T --> A[("RiskAssessment, scores, Alert, AuditEvent")]
```

| Rule | Severity | Points | Default limit |
|---|---|---|---|
| R01 Shared device | HIGH | 25 | 3 customers |
| R02 Shared proxy address | HIGH | 20 | 3 customers |
| R03 High transaction frequency | MEDIUM | 15 | 10 sent within 24 hours |
| R04 Large transaction | MEDIUM | 15 | 10,000 USD |
| R05 Rapid transfer sequence | HIGH | 20 | 5 transfers within 30 minutes |
| R06 Transfer chain | HIGH | 30 | 4 accounts, each passes on 80% or more within 24 hours, from 1,000 USD |
| R07 Back-and-forth transfers | MEDIUM | 15 | 4 in each direction |
| R08 Dormant account reactivated | MEDIUM | 20 | 90 days without activity, then 3,000 USD |
| R09 Linked to a flagged account | LOW | 10 | Partner scores 75 or more on the other rules; creates no alert |
| R10 Circular transfers | CRITICAL | 40 | Ring of 3 or 4 accounts, otherwise as R06 |

- **Score:** the points of the different rules that apply, at most 100. A rule counts once however often it triggers. 0 to 24 is LOW, 25 to 49 MEDIUM, 50 to 74 HIGH, 75 and above CRITICAL. The points are our judgement, not learned from real fraud cases.
- **Who gets it:** an account also carries R01 and R02 from its owner. A customer carries the rules of all their accounts.
- **Explanation:** every assessment lists each rule, its points and what was seen, so the score can be added up by hand.
- **Repeat runs:** an alert's id is derived from the rule and its subjects. A second run creates no duplicates and does not reset an alert's status. An alert stays when its pattern no longer matches.
- **When:** an administrator starts a run (`POST /risk/runs`), or the command line does. New rule settings apply from the next run. R06 and R10 run in the database as MATCH queries; time windows (R03, R05, R08) are computed in Python from one ordered read.

## Decisions

| Decision | Reason | Cost |
|---|---|---|
| REST instead of a Python driver | Official and documented | One HTTP round trip per command; batch scripts reduce this |
| One `TRANSFERS_TO` edge per account pair, one `Transaction` vertex per movement | Paths and rings are short to query; details stay complete | The totals must be updated in the same transaction. Script 15 checks them. |
| Users, audit events and risk assessments are documents, not vertices | They are looked up or appended, not traversed | An assessment points to its subject with a link instead of an edge |
| Constraints live in the database | Data stays valid whichever program writes it | The backend must translate database errors into clear messages |
