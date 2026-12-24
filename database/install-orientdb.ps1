# Installs the pinned OrientDB Community release into database/runtime (git-ignored).
# Usage: powershell -ExecutionPolicy Bypass -File database\install-orientdb.ps1 [-Zip <already downloaded zip>]
param([string]$Zip)
$ErrorActionPreference = 'Stop'

$Version = '3.2.58'
$Sha1    = '2cf427d990de301f3456ce77c25b8091d5e8a1ff'   # published on Maven Central next to the artifact
$Url     = "https://repo1.maven.org/maven2/com/orientechnologies/orientdb-community/$Version/orientdb-community-$Version.zip"
$Runtime = Join-Path $PSScriptRoot 'runtime'
$OdbHome = Join-Path $Runtime "orientdb-community-$Version"
$EnvFile = Join-Path (Split-Path $PSScriptRoot) '.env'

if (-not (Test-Path $OdbHome)) {
    New-Item -ItemType Directory -Force $Runtime | Out-Null
    if (-not $Zip) {
        $Zip = Join-Path $Runtime "orientdb-community-$Version.zip"
        $ProgressPreference = 'SilentlyContinue'
        Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $Zip
    }
    $actual = (Get-FileHash -LiteralPath $Zip -Algorithm SHA1).Hash.ToLower()
    if ($actual -ne $Sha1) { throw "Checksum mismatch for ${Zip}: $actual" }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::ExtractToDirectory($Zip, $Runtime)

    # The shipped config listens on every network interface; keep this server local.
    $cfg = Join-Path $OdbHome 'config\orientdb-server-config.xml'
    $xml = [IO.File]::ReadAllText($cfg).Replace('ip-address="0.0.0.0"', 'ip-address="127.0.0.1"')
    [IO.File]::WriteAllText($cfg, $xml)
    Write-Host "Installed $OdbHome"
} else { Write-Host "Already installed: $OdbHome" }

# Generate local secrets once. Values are never printed.
if (-not (Test-Path $EnvFile)) {
    function New-Secret([int]$Bytes) {
        $b = New-Object byte[] $Bytes
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        $rng.GetBytes($b); $rng.Dispose()
        -join ($b | ForEach-Object { $_.ToString('x2') })
    }
    $text = [IO.File]::ReadAllText((Join-Path (Split-Path $PSScriptRoot) '.env.example'))
    while ($text.Contains('<generated>')) {
        $i = $text.IndexOf('<generated>')
        $text = $text.Substring(0, $i) + (New-Secret 24) + $text.Substring($i + 11)
    }
    [IO.File]::WriteAllText($EnvFile, $text)
    Write-Host 'Created .env with generated passwords'
} else { Write-Host '.env already exists, left unchanged' }
