# Synthetic dataset

All people, accounts and transactions are invented. The random seed is fixed (`20261130`), so every run produces the same data: fingerprint `c919a3f1d14bd36b`.

## Load it

The server must be running and scripts 01 to 07 applied; see [database/README.md](../README.md). Run the first and third command in the project folder, the second in `backend`.

1. Generate and load the data (15 to 60 seconds):

   ```powershell
   python database\seed\load.py
   ```

2. Run the risk engine, which writes scores, assessments and alerts:

   ```powershell
   .venv\Scripts\python -m app.run_risk_engine
   ```

3. Add investigators and a case history:

   ```powershell
   python database\seed\cases.py
   ```

To start again, add `--replace` to the first command. **This deletes all graph data, risk assessments, alerts and investigations**, including cases entered by hand. Logins, sessions, risk rules and the audit log stay. Then repeat steps 2 and 3.

After loading, do not run scripts 05 and 06 on their own: they replace the DEMO records, which removes their links to alerts from the risk engine.

## What it contains

180 days, 4 June to 30 November 2026.

| Vertices | Count | | Edges | Count |
|---|---|---|---|---|
| Customer | 1,200 | | OWNS | 1,800 |
| Account | 1,800 | | INITIATED | 9,477 |
| Transaction | 10,613 | | RECEIVED_BY | 9,915 |
| Merchant | 120 | | TRANSFERS_TO | 2,491 |
| Device | 1,421 | | PAYS | 3,750 |
| IPAddress | 1,207 | | USES_DEVICE | 1,531 |
| | | | ACCESSED_FROM | 1,511 |
| | | | LOCATED_AT | 1,421 |
| | | | ASSOCIATED_WITH | 70 |
| **Total** | **16,361** | | **Total** | **31,966** |

Steps 2 and 3 add 160 alerts, 8 investigators, 60 investigations and 81 evidence records. The database also holds the few DEMO records of scripts 05 to 07, so its totals are slightly higher.

## Planted cases

The generator plants suspicious patterns among normal activity. It keeps the list to itself (`Dataset.planted`): the database holds no hint, so the risk engine has to find them.

| Rule | Planted | Found | Why more were found |
|---|---|---|---|
| R01 Shared device | 14 | 15 | DEMO scenario |
| R02 Shared proxy address | 12 | 13 | DEMO scenario |
| R03 High transaction frequency | 15 | 15 | |
| R04 Large transaction | 25 | 40 | 15 genuine large purchases |
| R05 Rapid transfer sequence | 15 | 15 | |
| R06 Transfer chain | 15 | 21 | Six planted rings of four accounts also form a chain |
| R07 Back-and-forth transfers | 12 | 12 | |
| R08 Dormant account reactivated | 12 | 13 | One other account meets the criteria |
| R10 Circular transfers | 15 | 16 | DEMO scenario |

R09 (linked to a flagged account) follows from the others and has no planted cases. It applies to 71 accounts.

Harmless look-alikes are included too: couples sharing a device, offices sharing an ordinary address, single customers using a proxy, and large purchases. Only the purchases are flagged, because an amount alone cannot tell them apart. That is why a finding is a reason to look, not proof.

## Simulated history

`cases.py` moves alert dates to shortly after the suspicious activity, as if the engine had been running all along. Case dates, statuses, assignments and resolutions are random, with the same fixed seed. Say so when showing them.

## Check it

```powershell
python database\run_script.py 15
```

Script 15 compares record counts and checks owners, transaction parties, balances, summary edges and edge ends. Every check must pass. The backend tests also compare the engine's rings, chains and large amounts with a separate search of the generated data.
