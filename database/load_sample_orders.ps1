param(
  [string]$Database = "asterbridge",
  [string]$User = "postgres",
  [string]$Password = $env:PGPASSWORD,
  [string]$HostName = "localhost",
  [string]$Port = "5432",
  [string]$CsvUrl = "https://raw.githubusercontent.com/nileshiq/SuperStore-Dataset-2019-2022/main/superstore_dataset.csv"
)

$ErrorActionPreference = "Stop"

function Find-PostgresTool {
  param([string]$ToolName)

  $fromPath = Get-Command $ToolName -ErrorAction SilentlyContinue
  if ($fromPath) {
    return $fromPath.Source
  }

  $matches = Get-ChildItem "C:\Program Files\PostgreSQL" -Recurse -Filter "$ToolName.exe" -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -like "*\bin\*" } |
    Sort-Object FullName -Descending

  if ($matches) {
    return $matches[0].FullName
  }

  return $null
}

$psql = Find-PostgresTool "psql"
if (-not $psql) {
  throw "psql was not found. Install PostgreSQL client tools or add psql.exe to PATH."
}

$createdb = Find-PostgresTool "createdb"
$dataDir = Join-Path $PSScriptRoot "data"
$csvPath = Join-Path $dataDir "superstore_dataset.csv"
$csvPathForPsql = $csvPath.Replace("\", "/")
$seedTemplatePath = Join-Path $PSScriptRoot "seed_from_superstore.sql"
$seedRuntimePath = Join-Path $dataDir "seed_from_superstore.generated.sql"

if ($Password) {
  $env:PGPASSWORD = $Password
}

New-Item -ItemType Directory -Force -Path $dataDir | Out-Null

Write-Host "Downloading public SuperStore sample dataset..."
Invoke-WebRequest -Uri $CsvUrl -OutFile $csvPath -UseBasicParsing

Write-Host "Checking database '$Database'..."
$safeDatabase = $Database.Replace("'", "''")
$dbExists = & $psql -h $HostName -p $Port -U $User -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$safeDatabase';"
if ($LASTEXITCODE -ne 0) {
  throw "Could not connect to Postgres on $HostName`:$Port as user '$User'."
}

if (-not ($dbExists -match "1")) {
  if (-not $createdb) {
    throw "Database '$Database' does not exist and createdb was not found on PATH."
  }

  Write-Host "Creating database '$Database'..."
  & $createdb -h $HostName -p $Port -U $User $Database
  if ($LASTEXITCODE -ne 0) {
    throw "Failed to create database '$Database'."
  }
}

Write-Host "Creating schema and loading rows into public.orders..."
$escapedCsvPath = $csvPathForPsql.Replace("'", "''")
(Get-Content $seedTemplatePath -Raw).Replace("__CSV_PATH__", $escapedCsvPath) |
  Set-Content -Path $seedRuntimePath -Encoding UTF8

& $psql `
  -h $HostName `
  -p $Port `
  -U $User `
  -d $Database `
  -f (Join-Path $PSScriptRoot "schema.sql") `
  -f $seedRuntimePath

if ($LASTEXITCODE -ne 0) {
  throw "Failed to load sample data into public.orders."
}

Write-Host "Done. Cube can point the orders cube at public.orders in database '$Database'."
