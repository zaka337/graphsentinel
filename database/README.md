# GraphSentinel database

OrientDB Community 3.2.58. Needs Java (tested with 21) and Python 3. Run the commands from the project folder.

## Set up

1. Install OrientDB and generate `.env` (once):

   ```powershell
   powershell -ExecutionPolicy Bypass -File database\install-orientdb.ps1
   ```

2. Start the server and leave the window open. Ctrl+C stops it.

   ```powershell
   powershell -ExecutionPolicy Bypass -File database\start-orientdb.ps1
   ```

3. In a second window, build the database. **`--reset` deletes the existing `graphsentinel` database first, including application users and the audit log.** Afterwards, create the demo logins again as described in [backend/README.md](../backend/README.md). To apply schema changes without losing data, run `python database\run_script.py 01 02 03 04 13` instead.

   ```powershell
   python database\run_script.py --reset --all
   ```

4. Check the connection and permissions:

   ```powershell
   python database\test_connection.py
   ```

## Open Studio

Go to http://localhost:2480/studio/index.html, choose `graphsentinel`, and sign in as `admin` with `ORIENTDB_ADMIN_PASSWORD` from `.env`.

## Scripts

| Script | Shows |
|---|---|
| 01_database_setup | CREATE DATABASE, ALTER DATABASE, CREATE USER |
| 02_schema_creation | CREATE, ALTER and DROP CLASS, inheritance |
| 03_property_definitions | CREATE, ALTER and DROP PROPERTY, constraints, typed edge ends |
| 04_indexes | CREATE, REBUILD and DROP INDEX, EXPLAIN |
| 05_vertex_creation | CREATE VERTEX, embedded documents |
| 06_edge_creation | CREATE EDGE, rejected edges |
| 07_insert_operations | INSERT, document classes, rejected records |
| 08_update_operations | UPDATE, UPSERT, MERGE, UPDATE EDGE, update through the graph |
| 09_delete_operations | DELETE, DELETE EDGE, DELETE VERTEX, TRUNCATE CLASS |
| 10_select_queries | Filter, sort, page, GROUP BY, LET, UNWIND |
| 11_graph_queries | MATCH, TRAVERSE, shortestPath |
| 12_advanced_analytics | Aggregation, network analysis, PROFILE |
| 13_security_and_roles | GRANT, REVOKE, CREATE USER, roles, row and column policies |
| 14_transaction_examples | BEGIN, COMMIT RETRY, ROLLBACK, atomicity |
| 15_database_validation | Counts and integrity checks |

Scripts 10 and 12 give meaningful results only after [loading the dataset](seed/README.md).

Run one script with `python database\run_script.py 11`. Add `--save` to write its output to `database/evidence/`.

Statements can also be pasted into Studio one at a time, except those marked `-- @server` (server command), and those containing `${...}` (replace it with the value from `.env`).
Scripts 05 and 06 belong together: running 05 again removes the demo edges, so run 06 after it. Do not run them on a database with the dataset loaded; see [seed/README.md](seed/README.md).

## Back up and restore

Stop the server first. In the free edition, OrientDB can only back up and restore through direct access to the files.

```powershell
python database\backup.py create
```

```powershell
python database\backup.py restore database\backups\<file>.zip graphsentinel_restored
```

`restore` never overwrites an existing database. With the server running again, compare the two:

```powershell
python database\backup.py compare graphsentinel graphsentinel_restored
```

A backup contains password hashes. The folder `database/backups/` is not part of version control.

## Benchmark

```powershell
python database\benchmark.py --store
```

This takes about seven minutes, needs mains power and uses a temporary database. See [docs/BENCHMARK_REPORT.md](../docs/BENCHMARK_REPORT.md).
