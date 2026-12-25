# backup_pg.ps1 — Daily automated PostgreSQL backup script (Windows Task Scheduler ready)
# Usage: .\backup_pg.ps1 -BackupDir "D:\campusx-backups"
param(
  [string]$BackupDir = "D:\campusx-backups",
  [int]$KeepDays = 14
)

$ErrorActionPreference = "Stop"
$envFile = Join-Path $PSScriptRoot "..\..\.env"
if (-not (Test-Path $envFile)) { throw ".env file not found at $envFile" }

$dbLine = Get-Content $envFile | Where-Object { $_ -match "^DATABASE_URL=" } | Select-Object -First 1
if (-not $dbLine) { throw "DATABASE_URL missing from .env" }
$dbUrl = $dbLine -replace "^DATABASE_URL=", ""

$pgDump = "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe"
if (-not (Test-Path $pgDump)) { $pgDump = "pg_dump" }

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$outFile = Join-Path $BackupDir "campusx_$stamp.dump"

& $pgDump --format=custom --no-owner --dbname="$dbUrl" --file="$outFile"
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed with exit code $LASTEXITCODE" }

# Prune backups older than KeepDays
Get-ChildItem -Path $BackupDir -Filter "campusx_*.dump" |
  Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$KeepDays) } |
  Remove-Item -Force

Write-Host "Backup complete: $outFile"
