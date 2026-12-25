# Project status

Last updated: 24 December 2026

**Current phase:** all eight phases are complete, with the open points below.

## Done

- **Database:** OrientDB 3.2.58; 10 vertex, 13 edge and 6 document classes; 50 indexes; 15 self-checking SQL scripts; limited rights for both application accounts; backup and restore
- **Data:** 1,200 synthetic customers, 10,613 transactions, 135 planted cases, fixed seed
- **Backend:** sign-in, three roles, audit log, risk engine with ten rules, cases, alerts, graph, Lab, benchmarks
- **Frontend:** redesigned on 24 December 2026 ([idea and references](docs/DESIGN_REFERENCES.md)); all pages, graph explorer, Database Intelligence Lab, benchmarks; light and dark; phone width
- **Evaluation:** benchmark on four sizes, security tests, accessibility tests
- **Online version:** https://graphsentinel.centralindia.cloudapp.azure.com, on an Azure trial that ends around 24 January 2027; see [docs/AZURE.md](docs/AZURE.md). It includes the opening animation (`frontend/components/opening`)
- **Submission:** report (Word and Markdown), slides for four speakers (23 for the talk, 14 more that open by a click) with speaker notes, video script, demonstration checklist, screenshots

## Tests executed on the final version

| Test | Passed |
|---|---|
| Backend, `pytest`, all in one database | 184 of 184 |
| Browser, `playwright` | 44 of 44 |
| Frontend units, `vitest` | 38 of 38 |
| SQL scripts from nothing, new database | 15 of 15 |
| `test_connection.py` on the project database | 10 of 10 |
| Backup restored and compared | 33 of 33 identical |
| Final backup `graphsentinel-20261224-151101.zip` restored and compared | 35 of 35 identical |

Details: [docs/TESTING_REPORT.md](docs/TESTING_REPORT.md).

## Open

| Point | Who or why |
|---|---|
| Names, roll numbers, instructor and university on the title page of the report; the names of the speakers in `presentation/team.json` | To be filled in by the students |
| Recording the video | To be done by the students, with `presentation/VIDEO_SCRIPT.md` |
| Docker Compose | Docker Desktop does not start here, so nothing could be tested and no file was written |
| Screen reader, other browsers, real phones | Not tested |

## Known limits

- Rate limits and the lock on cases cover one server process.
- The risk engine runs on request. Its points are our judgement.
- An alert stays when its pattern no longer matches.
- Case history and alert dates in the dataset are simulated.
- `load.py --replace` also removes investigators that belong to users created by hand.
- A database administrator can still change the audit log.
- Backup needs a stopped server.
- OrientDB's own `shutdown.bat` reported write errors here, and the database had to recover at the next start (no data was lost). Stop the server with Ctrl+C in its window.
- Start the backend with `--timeout-keep-alive 75`, as in its README. Without it, a request can fail when it is sent about five seconds after the previous one.
- Plain HTTP: see [docs/SECURITY.md](docs/SECURITY.md) before any use outside this computer.

## Decisions

See [docs/TECHNICAL_RESEARCH.md](docs/TECHNICAL_RESEARCH.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Resume here

1. Start OrientDB: `powershell -ExecutionPolicy Bypass -File database\start-orientdb.ps1`
2. Check it: `python database\run_script.py 15` and `python database\test_connection.py`
3. Start the backend and the frontend as described in their READMEs.
4. After changing the report or the slides, build them again: `python docs\build_report.py` and `node presentation\build_slides.js` followed by `presentation\finish_slides.ps1` (needs PowerPoint). This overwrites changes made in Word or PowerPoint.
