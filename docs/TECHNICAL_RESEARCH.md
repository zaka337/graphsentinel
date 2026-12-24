# Technical research

Researched and tested on 24 December 2026. "Tested" means executed on this machine against OrientDB 3.2.58; everything else is cited.

## Environment

| Item | Found |
|---|---|
| OS / memory | Windows 11 Pro, 64-bit, 15.7 GB RAM |
| Java | Oracle JDK 21.0.7 |
| Node.js / npm | 22.17.0 / 10.9.2 |
| Python | 3.14.4 |
| Git | 2.50.0 |
| Docker | Desktop 4.84.0 installed, engine does not start (see Risks) |
| Free disk | C: about 4 GB, D: about 57 GB |
| Ports 2424, 2480, 3000, 8000 | Free before installation |
| Project folder | Empty, not a Git repository |

## Decision 1: OrientDB Community 3.2.58

| Candidate | Finding |
|---|---|
| 3.2.59 (14 Dec 2026) | Newest release. On Docker Hub, but its native package was not on Maven Central when checked (HTTP 404). |
| **3.2.58 (9 Nov 2026)** | **Selected.** Available as an official Docker image and as a native package with a published checksum. |
| 4.x (`develop` docs) | Development version; no release listed on GitHub. |
| 3.1.x | Older line, still patched; no advantage here. |

The documentation used is the matching 3.2.x set. Commands from the `develop` pages are not used.

## Decision 2: native installation

`database/install-orientdb.ps1` downloads the Maven Central package, checks its SHA-1, unpacks it to `database/runtime`, restricts both listeners to `127.0.0.1` and generates random passwords in `.env`.

- Docker was the original plan, but its engine does not start on this machine and C: has too little free space.
- The official Docker image uses Java 8. Java 21 is not mentioned in the documentation we read, so it was tested: the server, every script and Studio work on it.
- OrientDB files stay on D:, inside the project folder.

## Decision 3: integration over the HTTP REST API

There is no official Python driver among the sources reviewed, so the backend will use the documented REST API through HTTPX. Studio uses the same port.

| Need | Endpoint | Tested |
|---|---|---|
| Any SQL with named parameters | `POST /command/<db>/sql/-/<limit>` with `{"command", "parameters"}` | Yes |
| Several statements in one transaction, with named parameters | `POST /command/<db>/script/-/<limit>` | Yes |
| Several statements without parameters | `POST /batch/<db>`, operation type `script` | Yes. Named parameters crash it with a ClassCastException. |
| Create or drop a database | `POST /servercommand` | Yes |
| List databases | `GET /listDatabases` | Yes |

Behaviour the backend client must handle:

- A command returns only **20 rows by default**. The limit must be passed explicitly.
- SQL syntax errors return 400, authentication and permission failures 401, and **constraint violations 500**. A 500 must therefore be classified by its message before it is reported as a server fault.
- Parameters are bound as values. An injection string passed as a parameter matched nothing.
- Connections should not share one OrientDB session (`OSESSIONID` cookie). Reading one customer 200 times, in two rounds: 6.0 to 6.6 ms per query with ten connections sharing a session, 2.8 ms with a session per connection. This was a quick design check, not a benchmark.
- Class and property names cannot be parameters. They must come from a fixed list in the code.

## Feature support in 3.2.58

| Feature | Status |
|---|---|
| Vertex, edge and document classes, inheritance, abstract classes | Tested |
| Property constraints, typed links, embedded documents | Tested |
| Unique, non-unique and composite indexes | Tested |
| MATCH, TRAVERSE, `shortestPath`, EXPLAIN, PROFILE | Tested |
| Bound parameter for `MAXDEPTH` in TRAVERSE | Not supported: syntax error. The backend checks the number and writes it into the statement |
| `maxDepth` of `shortestPath` | Counts one more than the steps: 13 is needed to find paths of 12 steps. Checked against distances computed separately |
| BEGIN, COMMIT RETRY, ROLLBACK, atomicity on error | Tested |
| Users and roles, permission denial | Tested |
| Data after a forced server stop and restart | Tested: recovered from the write-ahead log, all integrity checks pass |
| Studio | Tested: schema, queries and updates |
| PROFILE | Tested (script 12) |
| Backup and restore | Tested. The free edition cannot back up a *remote* database, so the server is stopped and the console opens the files directly (`plocal`). The console breaks on spaces in paths and ends with code 0 even after a failure; `backup.py` handles both. |
| Export and import over HTTP | Export works, but is not a snapshot while others write. Import needed more than an hour for this dataset and is not used. |
| Row and column policies, role inheritance | Tested (script 13). There is no CREATE ROLE; a role is a record of `ORole` |

## Findings that changed the design

1. **No default users.** Since 3.2 a new database has the roles admin, writer and reader but no users. Script 01 creates them. The 3.2.x security page still describes the old behaviour; the release notes and our test agree with each other.
2. **The `NOT {...}` MATCH pattern is experimental and unsafe for our case.** It removed every row as soon as any matching edge existed. Script 11 uses an explicit condition instead.
3. **`vertex` and unquoted `NOT LIKE` are parser errors.** Use another alias, and write `NOT (name LIKE ...)`.
4. **`ALTER CLASS ... DESCRIPTION` is not supported**; `CUSTOM` is.
5. **Record locks** (`LOCK RECORD`) are documented as working on memory storage only, so the project relies on optimistic transactions with retry.
6. **`$matched` inside a MATCH filter can refer to the wrong row.** Filtering `TRANSFERS_TO` edges with `where: (in = $matched.r.@rid)` returned rows where the edge did not end at `r`, which made script 15 report 166 false differences. No query uses it any more: comparisons between steps stand in the `WHERE` of a surrounding `SELECT`.
7. **Decimal literals are read as FLOAT.** `confidence = 0.85` does not find a DOUBLE of 0.85. Query parameters and DECIMAL amounts compare correctly.
8. **Choose the page before building the columns.** With `ORDER BY ... LIMIT` in one query, columns that follow edges are computed for every row. Moving sort and limit into an inner query cut the transaction list from about 380 to 45 ms.

9. **The role `writer` can grant itself every right.** Script 13 hides roles and policies from it. See [SECURITY.md](SECURITY.md).
10. **A REVOKE on one class replaces the general rule** for that class. The rights to keep must be granted again.

## Risks

| Risk | Effect | Response |
|---|---|---|
| Docker Desktop fails on stale socket files | No container setup on this machine | Native install is the only route. No Compose file, because it could not be tested. |
| Low space on C: | Docker or npm caches could fill it | Keep project data and caches on D: |
| Loading 5,000+ transactions over REST | Slow seeding | Solved: batch scripts load 48,327 records in about 15 seconds |
| Multi-hop queries on dense accounts | Slow or very large results | Depth and row limits in every graph endpoint |
| Starlette's test client warns that `httpx` support is deprecated | A later upgrade may break the tests | Versions are pinned in `requirements.txt` |

## References

- Releases: https://github.com/orientechnologies/orientdb/releases
- Package: https://repo1.maven.org/maven2/com/orientechnologies/orientdb-community/3.2.58/
- Docker image: https://hub.docker.com/_/orientdb
- What is new in 3.2: https://orientdb.dev/docs/3.2.x/release/3.2/What-is-new-in-OrientDB-3.2.html
- REST API: https://orientdb.dev/docs/3.2.x/misc/OrientDB-REST.html
- MATCH: https://orientdb.dev/docs/3.2.x/sql/SQL-Match.html
- SQL batch: https://orientdb.dev/docs/3.2.x/sql/SQL-batch.html
- Create index: https://orientdb.dev/docs/3.2.x/sql/SQL-Create-Index.html
- Database security: https://orientdb.dev/docs/3.2.x/security/Database-Security.html
- Backup and restore: https://orientdb.dev/docs/3.2.x/admin/Backup-and-Restore.html
