# SQL scripts

Each script has comments and says what to expect. The runner stops the check with FAILED if a result differs, or if a statement that must be rejected is accepted.

| Part | Scripts | Needs the full dataset |
|---|---|---|
| DDL: database, classes, properties, indexes | 01, 02, 03, 04 | no |
| DML: create, link, insert, update, delete | 05, 06, 07, 08, 09 | no |
| Queries: select, graph, analytics | 10, 11, 12 | 10 and 12 |
| Security, transactions, validation | 13, 14, 15 | no |

```powershell
python database\run_script.py 11
```

| Mark in a script | Meaning |
|---|---|
| `-- @title` | Heading in the output |
| `-- @expect-rows 3` | Exactly three rows must come back |
| `-- @expect-error` | OrientDB must reject the statement |
| `-- @as gs_app` | Runs under this database account |
| `-- @batch` to `-- @end` | Several statements sent together |
| `-- @server` | Command to the server, not to a database |

The recorded output is in [`../evidence`](../evidence). Do not run 05 and 06 on a database with the dataset loaded.
