# Security

What protects the system, how it was checked, and what is still missing. The tests are in `backend/tests/test_security.py`, `backend/tests/test_auth.py` and `database/scripts/13_security_and_roles.sql`.

## Three layers

| Layer | Protects | How |
|---|---|---|
| Browser | Session | Cookie is `HttpOnly` and `SameSite=Strict`; content security policy blocks code from other sites |
| Backend | Every request | Session and role are read from the database each time; inputs are validated; values are bound as parameters |
| OrientDB | The data, even if the backend has a bug | Each account has only the rights it needs; the server listens on localhost only |

## Who may do what

| Action | Administrator | Investigator | Auditor |
|---|---|---|---|
| See customers, accounts, transactions, alerts, cases, graph, Lab, benchmarks | yes | yes | yes |
| Work on alerts and cases, add evidence | yes | yes | |
| Audit log and audit report | yes | | yes |
| Users, risk rules, start the risk engine | yes | | |

A test sends every restricted request as every role. Another test fails when someone adds a changing route without giving it a rule.

## Database accounts

| Account | Used by | Cannot |
|---|---|---|
| `gs_app` (writer) | Backend | Change the schema, read database accounts, change roles, alter or delete audit events |
| `gs_reader` (reader) | Database Intelligence Lab | Change anything, see logins or sessions |
| `admin`, `root` | Setup, maintenance, Studio | Never used by the application |

### Finding: the default role `writer` can give itself every right

In OrientDB 3.2.58, an account with the built-in role `writer` may run `GRANT ALL ON database.systemclusters TO writer`. Afterwards it can read all database accounts. The backend never sends such a command, but a stolen `gs_app` password would have been enough. Script 13 hides roles and policies from `writer`, and the same command is now refused. The script and the tests check this as `gs_app` itself.

### A rule on one class replaces the general rule

`REVOKE DELETE ON database.class.AuditEvent FROM writer` also removes the right to insert, because the class then has a rule of its own that starts empty. The rights to keep must be granted again.

## Requirements and their checks

| Requirement | Solution | Checked by |
|---|---|---|
| Password hashing | Argon2id; unknown e-mail takes as long as a wrong password | `test_auth.py` |
| JWT | Signed, holds only a session id, 8 hours; logout and deactivation apply at once | `test_auth.py`: forged, unsigned, expired and replayed tokens |
| Role checks in the backend | On every route | `test_security.py` |
| Injection | Bound parameters; identifiers come only from lists in the code | Seven hostile texts against search, filters, record pages and the Lab |
| Safe errors | One format without database details; rejected input is not repeated | `test_auth.py`, `test_database_client.py` |
| Audit log | Same transaction as the change; cannot be altered or deleted by the backend | Script 13, `test_security.py` |
| Rate limit | 5 sign-in attempts per account and address, 30 per address, in 15 minutes | `test_auth.py` |
| CORS | Only the configured address | `test_security.py` |
| Secrets | In `.env`, outside version control; root and admin passwords are not loaded by the backend | Search of the built frontend, see below |

**Search for secrets, 24 December 2026.** None of the six passwords and keys from `.env` appears in the 60 files of the browser bundle or in the 254 project files outside `.env`. The bundle contains no account name, address or SQL statement of the database.

**Without a login,** OrientDB tells anyone who reaches port 2480 the names of its databases. It listens on this computer only; keep it that way. The common default login `guest` is refused.

## Limits

- The connection between backend and database, and the site itself, use plain HTTP. That is acceptable only on one machine.
- Rate limits are kept in memory for one backend process. Behind the frontend, the limit per address is shared by all users, unless `CLIENT_ADDRESS_HEADER` names a header that a trusted proxy sets.
- There is no second factor and no password reset by e-mail. An administrator sets a new password.
- The content security policy allows inline scripts, because Next.js needs them.
- An administrator of the database can still change the audit log. Preventing that needs a copy outside the database.
- Backups contain password hashes and all data, unencrypted. Keep them private.
- The API description at `/docs` on port 8000 is open to everyone who can reach the backend. It shows the routes, not the data.

## Temporary public link

`backend/start-public.ps1` starts the backend with settings for visitors from the internet; `docs/PUBLIC_DEMO.md` lists the differences, `backend/tests/test_public_mode.py` checks them.

## Before a real deployment

1. Serve the site over HTTPS and set `COOKIE_SECURE=true`.
2. Set `CORS_ORIGINS` to the real address. Keep ports 8000, 2424 and 2480 closed to the outside.
3. Create new passwords and a new `JWT_SECRET`. Do not create the demo logins.
4. Let the proxy limit requests by the real client address.
5. Encrypt backups and copy them to another machine.
6. Keep Studio reachable from the server only.
