#!/usr/bin/env bash
# Proves the schema on a throwaway SQL Server in Docker, the way provisioning day will run it:
# an empty OpenFridge database, the two contained users from prisma/sql/create-users.sql, then
# scripts/db-migrate.sh twice as openfridge_migrate. Checks that openfridge_app can read and write
# but not change the schema. The container and its passwords are gone when it ends.
set -euo pipefail
cd "$(dirname "$0")/.."
NAME=openfridge-migrate-check
PORT=${PORT:-14330}
pw() { echo "Of$(openssl rand -hex 12)9"; }   # upper, lower and digit: meets SQL Server's rules, no URL escaping
SA=$(pw); APP=$(pw); MIG=$(pw)

docker rm -f "$NAME" >/dev/null 2>&1 || true
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$NAME" -e ACCEPT_EULA=Y -e MSSQL_SA_PASSWORD="$SA" -p "$PORT:1433" \
  mcr.microsoft.com/mssql/server:2022-latest >/dev/null

sql() { docker exec "$NAME" /opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U sa -P "$SA" "$@"; }
for _ in $(seq 1 60); do sql -Q "SELECT 1" >/dev/null 2>&1 && break; sleep 2; done

# Azure SQL databases take contained users as they are; a local server needs containment on first.
sql -Q "EXEC sp_configure 'contained database authentication', 1; RECONFIGURE;" >/dev/null
sql -Q "CREATE DATABASE OpenFridge CONTAINMENT = PARTIAL;"
docker cp prisma/sql/create-users.sql "$NAME":/tmp/create-users.sql >/dev/null
echo "== users (first run, then again to show it is safe to repeat)"
sql -d OpenFridge -v APP_PASSWORD="$APP" MIGRATE_PASSWORD="$MIG" -i /tmp/create-users.sql -W -s '|'
sql -d OpenFridge -v APP_PASSWORD="$APP" MIGRATE_PASSWORD="$MIG" -i /tmp/create-users.sql -h -1 >/dev/null && echo "second run: ok"

url() { echo "sqlserver://localhost:$PORT;database=OpenFridge;user=$1;password=$2;encrypt=true;trustServerCertificate=true"; }
echo "== migrate, first run (empty database)"
DATABASE_URL=$(url openfridge_migrate "$MIG") scripts/db-migrate.sh
echo "== migrate, second run"
DATABASE_URL=$(url openfridge_migrate "$MIG") scripts/db-migrate.sh

echo "== tables"
sql -d OpenFridge -h -1 -W -Q "SET NOCOUNT ON; SELECT name FROM sys.tables ORDER BY name;"
sql -d OpenFridge -h -1 -W -Q "SET NOCOUNT ON; SELECT CONCAT(COUNT(*), ' migration row(s) applied') FROM _prisma_migrations WHERE finished_at IS NOT NULL;"

app() { docker exec "$NAME" /opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -d OpenFridge -U openfridge_app -P "$APP" -h -1 -W "$@"; }
echo "== openfridge_app"
app -Q "SET NOCOUNT ON; INSERT INTO [User](id,email) VALUES ('check','check@example.invalid'); DELETE FROM [User] WHERE id='check'; SELECT 'reads and writes: ok';"
if app -Q "CREATE TABLE NotAllowed (id INT);" >/dev/null 2>&1; then echo "schema change: ALLOWED (wrong)"; exit 1; else echo "schema change: refused (right)"; fi
