-- The two contained users in the OpenFridge database (docs/azure-resources.md, step 4).
-- Run once as the server's admin, connected to the OpenFridge database. Safe to run again:
-- each user and role membership is added only if missing. Passwords come in as sqlcmd variables:
--   sqlcmd ... -v APP_PASSWORD="..." MIGRATE_PASSWORD="..." -i prisma/sql/create-users.sql
-- and never live in this repository.
SET NOCOUNT ON;

IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = 'openfridge_app')
    CREATE USER openfridge_app WITH PASSWORD = '$(APP_PASSWORD)';
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = 'openfridge_migrate')
    CREATE USER openfridge_migrate WITH PASSWORD = '$(MIGRATE_PASSWORD)';

-- The running app reads and writes rows; it cannot change the schema.
IF IS_ROLEMEMBER('db_datareader', 'openfridge_app') = 0 ALTER ROLE db_datareader ADD MEMBER openfridge_app;
IF IS_ROLEMEMBER('db_datawriter', 'openfridge_app') = 0 ALTER ROLE db_datawriter ADD MEMBER openfridge_app;

-- Used only by `prisma migrate deploy` at release.
IF IS_ROLEMEMBER('db_ddladmin', 'openfridge_migrate') = 0 ALTER ROLE db_ddladmin ADD MEMBER openfridge_migrate;
IF IS_ROLEMEMBER('db_datareader', 'openfridge_migrate') = 0 ALTER ROLE db_datareader ADD MEMBER openfridge_migrate;
IF IS_ROLEMEMBER('db_datawriter', 'openfridge_migrate') = 0 ALTER ROLE db_datawriter ADD MEMBER openfridge_migrate;

SELECT p.name AS [user], r.name AS [role]
FROM sys.database_role_members m
JOIN sys.database_principals p ON p.principal_id = m.member_principal_id
JOIN sys.database_principals r ON r.principal_id = m.role_principal_id
WHERE p.name LIKE 'openfridge[_]%'
ORDER BY p.name, r.name;
