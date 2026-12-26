# Financial Fraud Detection and Investigation System

**GraphSentinel, built on the OrientDB multi-model graph database**

Advanced Database Management Systems, final project report

| | |
|---|---|
| Students, roll numbers | Zaka Ullah Waheed, 230991 |
|   | Syed Hammad Ali Shah, 230987 |
|   | Syed Hassan Raza, 230985 |
|   | Saif Ullah Awan, 230993 |
| Instructor | Dr. Muhammad Waqas Ahmed |
| University | Air University Islamabad |
| Date | 24 December 2026 |

## Abstract

Financial fraud often shows in how people, accounts and devices are connected, not in a single payment. GraphSentinel stores this network in OrientDB, a database that combines graph and document storage, and helps an investigator find, understand and document suspicious patterns.

The system has a database with 10 vertex classes and 13 edge classes, a synthetic dataset of 1,200 customers and 10,613 transactions, a FastAPI backend with a risk engine of ten explainable rules, and a Next.js web application with an interactive graph explorer. The engine found all 135 planted cases. Every score lists the rules and points behind it.

Measurements with up to 40,218 transactions show that a unique index makes finding one transaction about 180 times faster at the largest size, and that following relationships from one account stays at a few milliseconds from 600 to 4,800 customers. All automated tests passed on the final version.

All data is invented. A risk score marks activity worth reviewing; it is not proof of a crime.

## 1. Introduction

Banks record transactions as rows: who paid, how much, when. Fraud groups use this. They spread money over several accounts, share devices between supposedly separate customers, and send money in circles. Each row looks normal. The connections do not.

A graph database stores connections as data. This project uses one to build a complete investigation platform, from the database schema to the page on which an investigator closes a case.

## 2. Problem statement

- Rules on single transactions miss patterns that span several accounts.
- In a relational database, following money over several steps needs one self-join per step, and the number of steps must be known in advance.
- Analysts often receive a score without an explanation and cannot justify a decision.
- Transactions, devices, alerts and case notes are often kept in separate systems.

## 3. Objectives

1. Model customers, accounts, transactions, devices, addresses, merchants and cases as one graph in OrientDB.
2. Demonstrate DDL, DML, constraints, indexes, transactions, security, and backup and restore with scripts that can be run.
3. Detect ten suspicious patterns with rules that a person can check.
4. Let investigators explore the graph and document cases, with separate rights for three roles.
5. Measure performance on growing datasets and report the limits of the measurement.

## 4. Scope

**Included:** the database, synthetic data, risk engine, API, web application, benchmarks, security tests, and backup and restore on one machine.

**Not included:** real customer data, connection to a bank, machine learning, clusters of several database servers, a mobile app, and a comparison with other database products.

## 5. Background research

A property graph consists of vertices and edges, both with properties. A traversal starts at one vertex and follows edges. In OrientDB each vertex stores direct links to its edges, so one step does not search an index over all relationships.

The patterns in this project are known signs of account misuse: shared devices and proxy addresses, many payments in a short time, money passed on quickly through chains, circular transfers, and dormant accounts that become active again.

`docs/TECHNICAL_RESEARCH.md` records the technical research. Its results come from the official documentation and from tests on the installed version. Several findings changed the design; section 18 lists the most important ones.

## 6. OrientDB overview

OrientDB is an open-source multi-model database. This project uses Community Edition 3.2.58.

| Feature | Use in this project |
|---|---|
| Graph model | Vertices and typed edges for the financial network |
| Document model | Users, audit events, assessments; embedded documents with varying content |
| Classes and inheritance | Abstract classes `GraphEntity` and `Relationship` |
| SQL dialect | Familiar SELECT, INSERT and UPDATE, plus MATCH, TRAVERSE and `shortestPath` |
| Transactions | Optimistic, with record versions and automatic retry |
| Security | Accounts, roles, rights per class, policies per row and column |
| Studio | Web interface for administrators |

**Why OrientDB here?** The data is a network, and the same database also has to hold documents such as audit events. One system covers both, with a language close to SQL. The price is a smaller community and gaps in the documentation, which made testing necessary.

## 7. System requirements

| Component | Tested version |
|---|---|
| Operating system | Windows 11 Pro, 64-bit |
| Java | 21 |
| OrientDB | 3.2.58 Community |
| Python | 3.14 |
| Node.js | 22.17 |
| Browser | Chrome |
| Memory | 15.7 GB in the test machine; OrientDB uses up to about 3 GB |

Main functions: sign-in with three roles; dashboard; customer, account and transaction records; alerts; investigations with evidence and notes; graph explorer; Database Intelligence Lab; risk rules; benchmarks; users; audit log.

Main quality requirements: understandable scores, permissions enforced in the backend, readable at phone width and by keyboard, and no credentials in the browser.

## 8. Architecture

```mermaid
flowchart LR
    B["Browser"] --> N["Next.js, port 3000<br/>pages, graph explorer"]
    N -->|"/api"| F["FastAPI, port 8000<br/>roles, rules, SQL"]
    F -->|"gs_app: read and write"| O[("OrientDB 3.2.58<br/>port 2480, local only")]
    F -->|"gs_reader: read only"| O
    S["Studio, setup scripts"] -->|"administrator"| O
```

- **Presentation:** Next.js, TypeScript, Tailwind CSS, Cytoscape.js for graphs and Recharts for charts. It holds no database credentials.
- **Application:** FastAPI. Routes check the role and the input, services hold the business rules, repositories contain the SQL.
- **Data:** OrientDB is the only data store. The backend uses the documented HTTP interface.

There is no object mapper. Every SQL statement can be read in the repository modules.

## 9. Database design

| Kind | Classes |
|---|---|
| 10 vertex classes | Customer, Account, Transaction, Merchant, Device, IPAddress, Alert, Investigation, Investigator, Evidence |
| 13 edge classes | OWNS, INITIATED, RECEIVED_BY, TRANSFERS_TO, PAYS, USES_DEVICE, ACCESSED_FROM, LOCATED_AT, ASSOCIATED_WITH, GENERATED_ALERT, INVESTIGATED_IN, ASSIGNED_TO, CONTAINS_EVIDENCE |
| 6 document classes | ApplicationUser, UserSession, AuditEvent, RiskAssessment, RiskRule, BenchmarkRun |

**Constraints in the database.** Business keys are mandatory, unique and read-only. A transaction's amount is above zero and cannot change later, scores lie between 0 and 100, and status values come from fixed lists. The ends of edges are typed: the database rejects a customer that "owns" a device, and a payment that ends at a person instead of an account or a merchant. The data therefore stays valid whichever program writes it.

**Indexes.** 36 unique indexes protect 23 keys and prevent double edges in 13 edge classes. 15 more support filters and sorting.

## 10. Graph modeling

```mermaid
flowchart TB
    C([Customer]) -->|OWNS| A([Account])
    C -->|USES_DEVICE| D([Device])
    C -->|ACCESSED_FROM| IP([IPAddress])
    A -->|INITIATED| T([Transaction])
    T -->|RECEIVED_BY| A2([Account or Merchant])
    A -->|TRANSFERS_TO| A2
    A -->|GENERATED_ALERT| AL([Alert])
    AL -->|INVESTIGATED_IN| I([Investigation])
    I -->|CONTAINS_EVIDENCE| E([Evidence])
```

**When a vertex, when a document?** Records that are reached through relationships are vertices. Records that are only looked up or appended, such as audit events, are documents. Content that differs from record to record, such as transaction metadata, is an embedded document.

**Money movements are stored twice, on purpose.** Each movement is a `Transaction` vertex with all details. In addition, one `TRANSFERS_TO` edge per pair of accounts holds the number and the total. Rings and paths then need one step per transfer instead of two. The cost is that both must be updated in the same transaction. Script 15 checks that the totals agree.

## 11. DDL operations

Scripts 01 to 04 create the database, accounts, classes, properties and indexes. Examples from the scripts:

```sql
CREATE CLASS Customer EXTENDS GraphEntity;
CREATE PROPERTY Customer.customerId STRING (MANDATORY TRUE, NOTNULL TRUE, READONLY TRUE);
CREATE INDEX Transaction.transactionId UNIQUE;
```

![OrientDB Studio: properties and constraints of the class Customer](../screenshots/studio-class.png)

![OrientDB Studio: vertex and edge classes with record counts](../screenshots/studio-schema.png)

## 12. DML operations

Scripts 05 to 09 insert, link, change and delete records. Some statements are meant to fail, to prove that a constraint works. The script runner reports an error if such a statement is accepted.

```sql
-- Freeze every account that belongs to a user of one device: Device <- Customer -> Account
UPDATE (SELECT expand(in('USES_DEVICE').out('OWNS')) FROM Device WHERE deviceId = 'DEMO-D1')
SET accountStatus = 'FROZEN';
```

**Transactions.** Script 14 checks the balance and then moves money with five writes and an updated running total, which succeed or fail together. It also shows an explicit rollback and an invalid last statement that undoes the ones before it. An automated test sends 80 transfers from 8 clients at once and checks that no update is lost.

![OrientDB Studio: UPSERT creates a record and returns it](../screenshots/studio-update.png)

## 13. Advanced queries

**Circular transfers.** The pattern ends at the account where it began:

```sql
SELECT FROM (MATCH {class: Account, as: a} -TRANSFERS_TO-> {as: b}
             -TRANSFERS_TO-> {as: c} -TRANSFERS_TO-> {as: a}
             RETURN a.accountId AS first, b.accountId AS second, c.accountId AS third)
WHERE first < second AND first < third;
```

The last line keeps each ring once instead of three times.

**Follow the money** from one account over at most three transfers:

```sql
SELECT accountId, $depth AS hops FROM (
  TRAVERSE out('TRANSFERS_TO') FROM (SELECT FROM Account WHERE accountId = 'DEMO-A4')
  MAXDEPTH 3 STRATEGY BREADTH_FIRST) WHERE $depth > 0;
```

**How are two people connected?** `shortestPath()` answers this over all relationships in both directions.

Scripts 10 to 12 contain filters, grouping, network analysis and execution plans.

![OrientDB Studio: the ring query returns 11 rings](../screenshots/studio-query.png)

## 14. Application modules

| Module | What it does |
|---|---|
| Dashboard | Key figures, the next alerts to review, activity, risk levels, recent cases, all computed from the database |
| Customers, accounts, transactions | Search, filters, profile, explained score, connections, history |
| Alerts | The list beside the chosen alert, with its rule and a drawing of how the money moved |
| Cases | Status, assignment, evidence, notes and timeline |
| Graph explorer | Surroundings of a record, expansion, path between two records, filters, export |
| Database Intelligence Lab | Twelve prepared OrientDB queries with time, execution plan and explanation |
| Risk rules | Points and limits of the ten rules; starts the engine |
| Benchmarks | Stored measurements as charts and tables |
| Audit log and users | Who did what; logins and roles |

The interface follows published research on how fraud analysts work: everything about an alert is in one place, scores are explained, and only familiar kinds of charts are used. `docs/DESIGN_REFERENCES.md` lists the decisions and sources.

The Lab offers no free SQL input. It runs fixed queries under an account that can only read.

## 15. Fraud detection methodology

| Rule | Points | Applies when (default) |
|---|---|---|
| R01 Shared device | 25 | 3 customers use one device |
| R02 Shared proxy address | 20 | 3 customers use one proxy address |
| R03 High transaction frequency | 15 | 10 transactions sent within 24 hours |
| R04 Large transaction | 15 | 10,000 USD or more |
| R05 Rapid transfer sequence | 20 | 5 transfers within 30 minutes |
| R06 Transfer chain | 30 | 4 accounts, each passes on at least 80% within 24 hours |
| R07 Back-and-forth transfers | 15 | 4 in each direction |
| R08 Dormant account reactivated | 20 | 90 days without activity, then 3,000 USD |
| R09 Linked to a flagged account | 10 | Partner scores 75 or more on the other rules |
| R10 Circular transfers | 40 | Ring of 3 or 4 accounts |

The score is the sum of the points, at most 100. From 25 it is medium, from 50 high, from 75 critical. Each assessment stores the rules, their points and what was seen, so a person can add the score up.

**The points are our own judgement.** They were not learned from real fraud cases. An administrator can change them.

A repeated run creates no duplicate alerts and does not reset the work done on an alert.

## 16. Implementation details

- **Synthetic data.** A generator with a fixed seed creates 180 days of activity and plants 135 suspicious cases. The database holds no hint about them, so the engine must find them.
- **Sign-in.** Passwords are hashed with Argon2id. The browser holds a signed token in a cookie that scripts cannot read. The token contains only a session id; role and status are read from the database on every request, so a deactivated user is locked out at once.
- **Audit log.** A change and its audit event are written in one transaction. The backend's account can add events but cannot change or delete them.
- **Error handling.** Database errors are translated into clear messages. Internal details stay in the server log.
- **Limits.** Graph requests are limited in depth and size. The page says when a graph was cut, and the nearest records always come first.

## 17. Screenshots

All images show the running system with the synthetic dataset.

![Dashboard: all figures are counted in OrientDB](../screenshots/dashboard.png)

![Customer with the explained score](../screenshots/customer.png)

![Alerts: the list beside the chosen alert; the money trail shows in red how the money returns](../screenshots/alerts.png)

![Graph explorer: two steps around one customer; red marks high risk](../screenshots/graph-explorer.png)

![Investigation with evidence, assignment and timeline](../screenshots/case.png)

![Database Intelligence Lab: query, explanation, time and result](../screenshots/lab.png)

![Risk rules with points and limits](../screenshots/rules.png)

![Benchmarks page with the stored measurement](../screenshots/benchmarks.png)

![Audit log](../screenshots/audit.png)

## 18. Testing

Three kinds of automated tests ran on the final version, all against real OrientDB databases:

| Test | Passed |
|---|---|
| Backend tests (pytest) | 202 of 202 |
| Browser tests of the complete application (Playwright) | 44 of 44 |
| Frontend unit tests (Vitest) | 38 of 38 |
| SQL scripts from nothing in a new database | 15 of 15 |
| Connection and permission checks | 13 of 13 |
| Backup restored and compared | 33 of 33 items identical |

The browser tests also check every page for accessibility rules, for width at 390 pixels, and for errors in the browser, in three roles and two themes.

Findings that changed the design:

1. **The default role `writer` can give itself every right.** With it, the backend's account could have read all database accounts. Script 13 closes this gap. A later review showed that the account could still change past amounts and delete evidence. It now has only the rights the backend needs.
2. **`$matched` inside a MATCH filter returned wrong rows** on larger data. No query uses it now.
3. **`shortestPath` counts one more than the number of steps.** A limit of 12 found paths of at most 11 steps. A comparison with separately computed distances revealed it.
4. **The graph explorer dropped the edges of expanded records.** A browser test found the fault, and it was fixed.
5. **A benchmark on battery power gave times twice as long.** That run was discarded, and the script now refuses to measure on battery.

`docs/TESTING_REPORT.md` has the details.

## 19. Benchmarking

Each query ran 30 times after 5 warm-up runs, on four sizes of the dataset. Average time in ms, by number of transactions:

| Query | 5,603 | 10,613 | 20,333 | 40,218 | Results at the largest size |
|---|---|---|---|---|---|
| Insert 1 record | 1.60 | 1.35 | 1.38 | 1.25 | 1 |
| Accounts within 1 transfer | 1.23 | 1.47 | 0.99 | 0.93 | 3.9 |
| Accounts within 4 transfers | 2.40 | 1.79 | 2.35 | 1.66 | 63.7 |
| Shortest path between two accounts | 1.66 | 2.06 | 2.04 | 4.28 | 10.9 |
| Circular transfers over three accounts | 23.4 | 27.4 | 49.3 | 281.0 | 33 |
| Transactions and volume per day | 55.6 | 97.1 | 181.6 | 414.6 | 180 |
| Payments per merchant category, across edges | 15.4 | 26.5 | 49.3 | 92.0 | 10 |
| Find a transaction by its id, with index | 0.87 | 0.93 | 0.87 | 0.60 | 1 |
| Find a transaction by its id, without index | 18.4 | 32.7 | 62.2 | 106.2 | 1 |

- With an index, a lookup takes the same time at every size. Without one, the time grows with the data.
- Following relationships from one account stays below 3 ms up to four transfers away, because the size of the database does not matter, only the neighbourhood.
- Questions about the whole graph grow with the data. The ring query grew more than in proportion at the largest size; the reason was not found.

**Limits:** one laptop, one client, data that fits into memory, and OrientDB only. The numbers say nothing about other databases.

`docs/BENCHMARK_REPORT.md` has the full tables and the method.

## 20. Results

| Objective | Result |
|---|---|
| Graph model in OrientDB | 10 vertex and 13 edge classes, constraints enforced by the database |
| Scripts | 15 SQL scripts, each with comments and automatic checks |
| Detection | All 135 planted cases found; additional findings explained in `database/seed/README.md` |
| Investigation | Full path from alert to closed case, with audit log |
| Security | Roles checked on every route, two database accounts with limited rights |
| Backup | Restored copy identical to the original in all 33 compared items |
| Performance | See section 19 |

The detection result shows that the rules work as specified. It says nothing about real fraud, because the same project defined both the rules and the planted cases.

## 21. Limitations

- **Synthetic data.** Real data is larger, messier and changes over time.
- **Judged weights.** The points of the rules are not calibrated.
- **One machine.** Several database servers, many users at once and data larger than memory were not tested.
- **No product comparison.** The measurements do not show that OrientDB is faster or slower than another database.
- **Backup needs a stopped server** in the free edition. Incremental backup is part of the Enterprise edition.
- **Plain HTTP.** Real use needs HTTPS and the steps in `docs/SECURITY.md`.
- **The engine runs on request,** not after every transaction.
- **No container setup was tested,** because Docker does not start on the development machine.

## 22. Future enhancements

1. Check each transaction as it arrives.
2. Learn the weights from decided cases and measure false alarms.
3. Use community detection to find larger groups.
4. Compare with a relational database on the same data and questions.
5. Test several servers with replication.
6. Add a second factor for sign-in.

## 23. Conclusion

GraphSentinel shows how a multi-model database supports fraud investigation from the first signal to the closed case. Rings, chains and shared devices are short queries, because relationships are stored and not computed. The same database holds users, audit events and flexible documents.

The project also shows the limits. Whole-graph analysis grows with the data, documentation gaps cost time, and a default role had more rights than it should. Each of these was found by testing, and that is the main lesson of the project: a database feature should be tried before a design depends on it.

## 24. References

1. OrientDB releases: https://github.com/orientechnologies/orientdb/releases
2. What is new in OrientDB 3.2: https://orientdb.dev/docs/3.2.x/release/3.2/What-is-new-in-OrientDB-3.2.html
3. OrientDB REST API: https://orientdb.dev/docs/3.2.x/misc/OrientDB-REST.html
4. OrientDB SQL, MATCH: https://orientdb.dev/docs/3.2.x/sql/SQL-Match.html
5. OrientDB SQL batch: https://orientdb.dev/docs/3.2.x/sql/SQL-batch.html
6. OrientDB SQL, CREATE INDEX: https://orientdb.dev/docs/3.2.x/sql/SQL-Create-Index.html
7. OrientDB database security: https://orientdb.dev/docs/3.2.x/security/Database-Security.html
8. OrientDB backup and restore: https://orientdb.dev/docs/3.2.x/admin/Backup-and-Restore.html

## Appendix: SQL scripts

The 15 scripts are in `database/scripts/`, and the recorded output of each run is in `database/evidence/`. The Word version of this report contains the scripts in full.

| Script | Content |
|---|---|
| 01 | Database and accounts |
| 02 to 04 | Classes, properties and constraints, indexes |
| 05 to 07 | Vertices, edges, inserts |
| 08 and 09 | Updates and deletes |
| 10 to 12 | Selects, graph queries, analytics |
| 13 | Roles, rights, row and column policies |
| 14 | Transactions |
| 15 | Integrity checks |
