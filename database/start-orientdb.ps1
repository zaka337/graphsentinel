# Starts the OrientDB server in the foreground (Ctrl+C stops it cleanly).
# Studio: http://localhost:2480/studio/index.html
$ErrorActionPreference = 'Stop'
$OdbHome = Join-Path $PSScriptRoot 'runtime\orientdb-community-3.2.58'
if (-not (Test-Path $OdbHome)) { throw 'OrientDB is not installed. Run database\install-orientdb.ps1 first.' }

$envFile = Join-Path (Split-Path $PSScriptRoot) '.env'
$line = Get-Content $envFile | Where-Object { $_ -match '^ORIENTDB_ROOT_PASSWORD=' } | Select-Object -First 1
if (-not $line) { throw 'ORIENTDB_ROOT_PASSWORD is missing from .env' }
# Read by the server on first start only, to create the root server user.
$env:ORIENTDB_ROOT_PASSWORD = $line.Split('=', 2)[1]

Set-Location (Join-Path $OdbHome 'bin')   # the shipped log settings use paths relative to bin
$javaArgs = @(
    '-server', '-Xms512M', '-Xmx2G',
    '-Dstorage.diskCache.bufferSize=1024',
    '-Djna.nosys=true', '-Djava.awt.headless=true', '-Dfile.encoding=UTF8',
    '-Djava.util.logging.manager=com.orientechnologies.common.log.ShutdownLogManager',
    '-Djava.util.logging.config.file=../config/orientdb-server-log.properties',
    '-Dorientdb.config.file=../config/orientdb-server-config.xml',
    '-Dorientdb.www.path=../www',
    '-DORIENTDB_HOME=..',
    '-cp', '../lib/*;../plugins/*',
    'com.orientechnologies.orient.server.OServerMain'
)
& java @javaArgs
