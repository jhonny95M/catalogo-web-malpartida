# Restaura un backup creado con backup-db.ps1. REEMPLAZA los datos actuales.
# Uso: .\scripts\restore-db.ps1 backups\catalogo_2026-10-17_120000.dump
param([Parameter(Mandatory)][string]$File)
$ErrorActionPreference = 'Stop'

if (-not (Test-Path $File)) { throw "No existe el archivo: $File" }

$answer = Read-Host "Esto reemplazará los datos actuales con '$File'. Escribe SI para continuar"
if ($answer -ne 'SI') { Write-Host 'Cancelado.'; exit 1 }

docker cp $File catalogo-db:/tmp/restore.dump
docker exec catalogo-db pg_restore -U catalogo -d catalogo --clean --if-exists --no-owner /tmp/restore.dump
$code = $LASTEXITCODE
docker exec catalogo-db rm /tmp/restore.dump
if ($code -ne 0) { throw 'pg_restore terminó con errores.' }

Write-Host 'Restauración completada.'
