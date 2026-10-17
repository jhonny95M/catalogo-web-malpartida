# Crea un backup de la base de datos en la carpeta backups\
# Uso: .\scripts\backup-db.ps1
$ErrorActionPreference = 'Stop'

$root = Split-Path $PSScriptRoot -Parent
$dir = Join-Path $root 'backups'
New-Item -ItemType Directory -Force $dir | Out-Null

$file = Join-Path $dir ("catalogo_{0}.dump" -f (Get-Date -Format 'yyyy-MM-dd_HHmmss'))

docker exec catalogo-db pg_dump -U catalogo -d catalogo -Fc -f /tmp/backup.dump
if ($LASTEXITCODE -ne 0) { throw 'pg_dump falló. ¿Está corriendo el contenedor catalogo-db?' }
docker cp catalogo-db:/tmp/backup.dump $file
docker exec catalogo-db rm /tmp/backup.dump

Write-Host "Backup creado: $file"
