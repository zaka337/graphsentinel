# Implementation roadmap

All phases are complete, except for the container setup: Docker does not start on the development machine, so no Compose file was written.

A phase is complete only when its check has been run and passed.

| Phase | Work | Check before moving on |
|---|---|---|
| 0 Research | Environment, version, integration, architecture | Documents written from tested facts |
| 1 Database foundation | Install, schema, constraints, indexes, sample graph | `run_script.py --reset --all` and `test_connection.py` report 0 failures |
| 2 Backend foundation | FastAPI, REST client, login, roles, audit log, rate limit | Automated tests for login, each role, and database errors |
| 3 Dataset and logic | Seed generator with a fixed seed, customer, account and transaction services, 10-rule risk engine | Two runs give the same dataset; script 15 passes on it; each rule finds its planted case |
| 4 Frontend | Design system, shell, login, dashboard, customers, accounts, transactions, cases, alerts | Every page shows API data with loading, empty and error states |
| 5 Graph intelligence | Graph explorer, path finding, Database Intelligence Lab (12 queries) | Explorer and Lab run on the seeded graph within set limits |
| 6 Benchmarks and security | Repeated measurements at several sizes, access tests, backup and restore | A restored copy passes script 15; raw results saved |
| 7 Refinement | Full test run, fixes, responsive and keyboard checks, Docker Compose | All tests pass; setup steps followed from scratch |
| 8 Deliverables | Report, 15 to 18 slides, video script, screenshots, demo checklist | Every number and image comes from the running system |

## SQL scripts

| Script | Phase | State |
|---|---|---|
| 01 to 07, 11, 14, 15 | 1 | Done, pass |
| 08 updates, 09 deletes, 10 selects | 3 | Done, pass |
| 12 analytics | 3 | Done, pass |
| 13 security and roles | 6 | Done, pass |

## Dependencies between phases

- Phase 4 needs the Phase 2 and Phase 3 API.
- The Phase 6 benchmarks and the script 12 results need the Phase 3 dataset.
- Phase 8 needs a finished application, because its screenshots and figures must be real.
