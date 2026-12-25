# Testing report

Final run on 24 December 2026, on the version described in this folder. Every automated test uses a real OrientDB server and temporary databases, never the project database.

## Results

| Test | What it covers | Passed |
|---|---|---|
| Backend, `pytest` | Database client, sign-in, roles, users, audit log, customers, accounts, transactions, risk engine, cases, alerts, graph, Lab, security, transactions | 202 of 202 |
| Browser, `playwright` | The complete application in Chrome with the full dataset | 44 of 44 |
| Frontend units, `vitest` | Formatting, filters, safe redirects, components, money trail, graph calculations | 38 of 38 |
| Types and style | TypeScript, Ruff | no findings |
| SQL scripts from nothing | All 15 scripts in a new database | 15 of 15 |
| SQL scripts on the full dataset | 02 to 04 and 08 to 15 | 11 of 11 |
| `test_connection.py` | Parameters, injection, rights of both accounts | 13 of 13 |
| Backup and restore | Every class, property, index and record compared by checksum | 33 of 33 identical |

The last full browser run passed 44 of 44 tests. In the full run before the test of the dashboard numbers was shortened, that test exceeded its time limit.

## Database

| Subject | How it is tested |
|---|---|
| Schema, constraints, indexes | Scripts 02 to 07 include statements that must be rejected |
| Relationship integrity | Script 15: owners, both ends of each transaction, edge ends, totals of summary edges against single transactions |
| Setup from nothing | Scripts, dataset, risk engine, logins and case history in a new database: 14 record counts equal those of the project database |
| Transactions | Script 14; 80 transfers from 8 clients at once lose nothing; an invalid last statement undoes the ones before it |
| Forced stop | Server killed and restarted in Phase 1; all integrity checks passed |
| Backup | 29.7 s to back up, 55.3 s to restore under a new name; script 15 passed on the copy; restoring over an existing name is refused |

## Risk engine

All 135 planted cases are found. Rings, chains and large amounts are also compared with a separate search of the generated data. A second run creates no duplicates and keeps the status of alerts.

The rules and the planted cases come from the same project. The result shows that the rules work as specified, not how well they would find real fraud.

## Security

- Every route except sign-in and the health check refuses a request without a login.
- Each role is tested against every restricted route. A new changing route without a rule makes a test fail.
- Seven hostile texts are sent to search, filters, record pages and the Lab. None changes data or reveals an error of the database.
- 14 forbidden commands are sent directly with the two database accounts. All are refused.

See [SECURITY.md](SECURITY.md) for the limits.

## Usability

Four tests open 17 to 19 pages each: three roles, dark and light, 1440 and 390 pixels wide. They fail on any WCAG 2.1 A or AA violation the axe checker finds, on a page wider than the screen, and on any error in the browser console. Automatic checks find only some of the possible accessibility problems; no test with a screen reader or with users took place.

## Response time

Median of 12 requests through the running application, project database with 10,618 transactions:

| Page | Time |
|---|---|
| Most lists and records | 23 to 85 ms |
| Search over all record types | 83 ms |
| Dashboard | 109 ms (318 ms before the change below) |
| Graph totals | 181 ms |
| Page 100 of all transactions | 280 ms |

300 requests with 20 at once took 10.2 s without a server error.

## Faults found and fixed since Phase 5

| Fault | Found by | Fix |
|---|---|---|
| The database role `writer` could give itself every right | Direct attempt with the backend's account | Script 13 |
| The backend's account could change past amounts, delete evidence and create classes | Review: harmful statements tried as that account | Narrow rights and read-only fields (scripts 03 and 13) |
| The schema accepted an amount of zero, the currency `???`, an e-mail without @, the same national ID twice and a payment to a person | The same review | Stricter rules (scripts 02 to 04) |
| Queries of the Lab's read-only account took up to 50 times longer than necessary | Timing the same query with three accounts | Another policy for its role (script 13) |
| The example transfer did not check the balance or update the running total | The same review | Script 14 |
| Expanding a record in the graph dropped its edges | Browser test | Edges are added to the ones already shown |
| `shortestPath` found paths of at most 11 instead of 12 steps | Comparison with separately computed distances | Limit raised by one |
| A hidden record could come back underneath another one, where it could not be clicked | Browser test that failed only sometimes | Records return to their old place, and new ones never cover others; test repeated 12 times |
| Links in sentences marked by colour alone; scrolling areas not reachable by keyboard; profile button with a different spoken name | Accessibility test | Underline, focus, matching name |
| Benchmark time without time zone | Backend test | Same time type as the other routes |
| Dashboard read all transactions to find the newest one | Measurement | Uses the index |
| Alert list showed a code instead of a name | Looking at the screenshots | Readable name everywhere |
| A request sent about five seconds after the previous one could fail with error 500: the backend closed idle connections just as the frontend reused them (23 of 572 requests aimed at that moment) | Browser test that failed only once | Backend keeps idle connections for 75 s (`--timeout-keep-alive 75`); 0 of 605 failed when measured again |
| When the first alert opened by itself, it could cancel a click on another page | Browser tests that failed only sometimes | The first alert opens without changing the address; a new test forces this moment |
| The dashboard numbers for high-risk alerts and suspicious accounts opened unfiltered lists | Looking at the page | Exact filters; a test compares every number with its list |
| Expired sessions stayed in the database | Review | Removed at the next sign-in |

## Not tested

- Several servers, many users over a long time, data larger than memory
- Browsers other than Chrome, and real phones
- Any container setup: Docker does not start on the development machine
- Real financial data
