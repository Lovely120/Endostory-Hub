# Applique les migrations (puis le seed de DEV) dans le conteneur supabase-db.
# À lancer UNE FOIS, après `docker compose up -d`, quand les conteneurs sont "healthy".
# Usage : .\scripts\db-init.ps1            (migrations + compte de dev)
#         .\scripts\db-init.ps1 -NoSeed    (migrations seulement)
param([switch]$NoSeed)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$files = Get-ChildItem (Join-Path $root "supabase\migrations\*.sql") | Sort-Object Name
if (-not $NoSeed) { $files += Get-Item (Join-Path $root "supabase\seed.sql") }
foreach ($f in $files) {
  Write-Host "-> $($f.Name)"
  docker cp $f.FullName supabase-db:/tmp/current.sql
  docker exec supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q -f /tmp/current.sql
  if ($LASTEXITCODE -ne 0) { throw "Echec sur $($f.Name)" }
}
Write-Host "Base initialisée."
