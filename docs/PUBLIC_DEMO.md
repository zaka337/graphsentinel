# Temporary public link

Shows the application to someone elsewhere through a free Cloudflare quick tunnel. The application stays on this computer; the link works only while the three programs and the tunnel run, and the address changes at every start. Cloudflare offers quick tunnels for tests and demonstrations, without a guarantee.

## Before the first time

1. Put `cloudflared-windows-amd64.exe` from https://github.com/cloudflare/cloudflared/releases into `tools/cloudflared/` as `cloudflared.exe` and compare its SHA-256 with the one on that page. The folder is not in version control.
2. Give the visitors a password of their own, inside `backend/`: `.\.venv\Scripts\python.exe -m app.set_demo_password --visitor`. It invents one for `auditor@example.com`, the login for visitors, and writes it to `.env` as `VISITOR_PASSWORD`. The other two logins keep theirs. To type both passwords yourself, use `--public` instead.

## Start

One terminal each, with OrientDB already running:

| Where | Command |
|---|---|
| `backend/` | `.\start-public.ps1` |
| `frontend/` | `npm run build` once, then `npx next start --hostname 127.0.0.1 --port 3000` |
| project folder | `.\tools\cloudflared\cloudflared.exe tunnel --url http://127.0.0.1:3000` |

The last command prints the `https://….trycloudflare.com` address. Use this address yourself too: the session cookie is sent over HTTPS only.

## Stop

Ctrl+C in the tunnel's terminal closes the link at once. Then stop the frontend and backend and start them as described in the README.

## What is different from the local start

- The session cookie is `Secure`, and every start creates a new signing key, which ends all earlier sessions.
- The sign-in limit counts each visitor by the address that Cloudflare reports, so one visitor cannot block the others.
- Visitors share the auditor login. It can read everything but change nothing, not even its own password.
- The audit log, which visitors can read, keeps only the network part of an address, and no e-mail address that belongs to no account. Such addresses recorded earlier stay in the log, but visitors see "unknown account".
- Only the website is reachable. OrientDB, Studio and the API description stay on this computer.
