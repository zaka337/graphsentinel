# Online version on Azure

https://graphsentinel.centralindia.cloudapp.azure.com

A virtual server (Standard_D2as_v5, 8 GB, Ubuntu 24.04, Central India) in the resource group `graphsentinel`. It was set up on 25 December 2026 with the credit of the Azure free trial, which lasts 30 days. The dataset is the same invented one as on the laptop; the database, passwords and audit log are separate.

## What runs there

| Service | Program | Listens on |
|---|---|---|
| `caddy` | Certificate, https | Ports 80 and 443, public |
| `gs-frontend` | Website | 127.0.0.1:3000 |
| `gs-backend` | API | 127.0.0.1:8000 |
| `gs-database` | OrientDB | 127.0.0.1:2480 and 2424 |

All four start with the server. Each GraphSentinel service has a system account of its own without a login. The backend gets only its own database passwords; the one of the database root stays in a folder that only the server's administrator can read.

## Security

- Azure lets in only ports 80 and 443, and SSH from one address. SSH accepts only the key, never a password. When the address of your connection changes, set it again in the portal: network security group `graphsentinel-nsg`, rule `SSH`, source "My IP address".
- The backend runs in the public mode described in [PUBLIC_DEMO.md](PUBLIC_DEMO.md): visitors share the auditor login and can change nothing. Here the visitor's address comes from Caddy, which always sets it itself.

## Everyday use

Connect: `ssh -i <key file> zaka@20.244.33.173`

| Task | Command on the server |
|---|---|
| State | `systemctl status gs-database gs-backend gs-frontend caddy` |
| Messages of a service | `sudo journalctl -u gs-backend -n 50` |
| Restart | `sudo systemctl restart gs-backend` |

To save credit, stop the server in the Azure portal. The address stays the same, and the site is back shortly after a start. To end all costs, delete the resource group `graphsentinel`; this deletes the server and its data for good.

There is no automatic backup and no automatic update from GitHub.

## Checked on 25 December 2026

- Backend tests on the server (Python 3.12): 184 of 184.
- From outside: valid certificate, ports 2480, 2424, 8000 and 3000 closed, no API description, no Studio, no data without signing in.
- All three roles get exactly their rights, and a visitor cannot add users or change the password.
- Eleven pages opened in Chrome as a visitor without an error.
- After a restart of the server, the site came back by itself in about half a minute.
