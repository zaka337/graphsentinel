# Demonstration checklist

## Before (15 minutes)

- [ ] Connect the power supply. On battery everything takes about twice as long.
- [ ] Start OrientDB, the backend and the frontend; see the [README](../README.md).
- [ ] Check the database: 0 failures expected.

  ```powershell
  python database\run_script.py 15
  ```

  ```powershell
  python database\test_connection.py
  ```

- [ ] Sign in as administrator at http://localhost:3000. The logins are in [backend/README.md](../backend/README.md).
- [ ] Open Studio at http://localhost:2480/studio/index.html and sign in as `admin`.
- [ ] Open the slides on the computer you will use, and test one link and one animation. If the live application fails, click the pictures on slide 19.

## Database

- [ ] Studio: vertex classes, edge classes, one class with its properties
- [ ] Script 03: a rejected value
- [ ] Script 11: rings, path, everything around a case
- [ ] Script 13: the backend's account cannot raise its own rights
- [ ] Script 14: commit, rollback, a failed transfer
- [ ] Backup file in `database/backups/`; explain why the server must be stopped

Do not run scripts 05, 06 or `--reset` during the demonstration. They remove data.

## Application

- [ ] Dashboard: change the period
- [ ] Search with Ctrl+K for `C-00089`; show "Why this score"
- [ ] Alerts: filter by severity, go through the list with J and K, explain the money trail
- [ ] Graph explorer: expand a record, hide a type, find a path
- [ ] Case: create, assign, add evidence, change the status
- [ ] Lab: run two queries, show plan and explanation
- [ ] Benchmarks: with and without an index
- [ ] Sign in as auditor: audit log yes, editing no
- [ ] Phone width and dark theme

## Likely questions

| Question | Short answer |
|---|---|
| Why not a relational database? | It would work. Variable-length paths and rings need recursive queries or many joins there. We did not measure the difference. |
| Is the data real? | No. A generator with a fixed seed creates it. |
| How good is the detection? | It finds all 135 planted cases. That proves the rules work, not that they find real fraud. |
| Why are transfers stored as vertices and edges? | Vertices keep each detail. Edges make paths and rings short. Script 15 checks that both agree. |
| What if two people change the same record? | OrientDB compares record versions. The later change fails and is tried again. |
| Can Lab users run any SQL? | No. Twelve fixed queries, under an account that can only read. |
| Biggest limitation? | One machine, invented data, and weights that we chose ourselves. |
