# Starts the backend for a public demonstration through a Cloudflare tunnel. See docs/PUBLIC_DEMO.md.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$bytes = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$env:JWT_SECRET = [Convert]::ToBase64String($bytes)   # A new key at every start: all earlier sessions end.
$env:COOKIE_SECURE = 'true'
$env:CLIENT_ADDRESS_HEADER = 'CF-Connecting-IP'       # Cloudflare always sets this itself.
$env:VISITOR_EMAIL = 'auditor@example.com'
& .\.venv\Scripts\python.exe -m uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8000 --log-level warning --timeout-keep-alive 75
