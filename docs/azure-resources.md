# Azure resources Open Fridge needs

Nothing here has been created. Each item costs money or touches shared infrastructure, so it waits for a go-ahead. Prices are not given here because they haven't been checked.

## Decision (2026-12-23): its own resource group and its own SQL server

Chosen: option B below.

The plan doc put the database on the existing Dock Optimizer SQL server (`dockoptimizerdbserver`). Since then the goal is sharper: Open Fridge should not be able to affect Dock Optimizer. That points to a separate logical SQL server.

| | A: new database on `dockoptimizerdbserver` | B: new logical server in its own resource group |
| --- | --- | --- |
| Isolation | Shares the server admin login and server-level firewall rules with the production `DockOptimizer` database. A firewall rule added for Open Fridge opens the network path to production too (a password is still needed) | Nothing shared. Its admin, firewall and backups touch only Open Fridge |
| Cost | The database only | The same: a logical server has no charge of its own; the database is billed by its tier |
| Work | One database, one contained user | One more server to know about |
| Pick | | **B (chosen)** |

Everything below assumes B, in `centralus` to sit near Dock Optimizer, whose API it calls on every tap.

## To create

1. **Resource group** `openfridge` in `centralus`.
2. **Azure SQL logical server** `openfridge-sql`, Microsoft Entra admin set to an Akash-owned identity, public network access on, "Allow Azure services" **off**.
3. **Database** `OpenFridge` on it, the smallest DTU tier (Basic or S0). The tables are small: operators, kiosks, tap sessions, badge-link log.
4. **Two contained users** in `OpenFridge`:
   - `openfridge_app` (db_datareader, db_datawriter) for the running app.
   - `openfridge_migrate` (db_ddladmin plus the above) used only by `prisma migrate deploy` at release.
5. **Container registry**: a Basic ACR `openfridgeacr` in the resource group, or GitHub Container Registry. Not `dockoptimizerjobs`, so the two don't share pull rights.
6. **Container Apps environment** `openfridge-env` (Consumption) and **container app** `openfridge-portal` built from `apps/operator-portal/Dockerfile`:
   - Ingress external, HTTPS only, target port 3000.
   - At least one replica, so a kiosk tap never waits for a cold start.
   - Secrets: `DATABASE_URL` (as `openfridge_app`), `AUTH_SECRET`, `OF_ENCRYPTION_KEY`, `BADGE_HMAC_KEY`, `EMAIL_SERVER`, `EMAIL_FROM`, and `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` if Google sign-in is wanted.
   - Plain settings: `AUTH_URL=https://www.open-fridge.com` (the bare domain redirects to www), `DOCK_OPTIMIZER_BASE_URL` set to the production Dock Optimizer URL (staging's for a test deployment).
7. **SQL firewall**: the Container Apps environment's outbound IP as a rule on `openfridge-sql`. With option A this would have to be a database-level rule (`sp_set_database_firewall_rule`), never a server-level one.
8. **Email for sign-in links**: SMTP from a provider of your choice, or a new Azure Communication Services email resource with its own sender domain (`open-fridge.com`). Reusing `dockoptimizeremailservice` would tie the two together.
9. **Custom domain**: `open-fridge.com` pointed at the container app with a managed certificate. Today it points at Vercel.
10. **Key Vault** (optional): `OF_ENCRYPTION_KEY` and `BADGE_HMAC_KEY` are the two values that can't be regenerated without breaking things, so they deserve a vault and a backup.

Outside Azure: a Google OAuth client if Google sign-in is wanted.

## What Dock Optimizer needs for a customer

No new Azure resources. For each operator org, a Dock Optimizer SuperAdmin turns on "Inventory: self-serve kiosks" and the org needs an active Inventory Manager subscription. The org's admin then makes one kiosk key per fridge and one staff-list key on Inventory, Settings, Kiosks.

## Open questions

- Which Dock Optimizer company does an operator use: one per customer that we set up, or one they sign up for?
- Singapore taps reach `centralus` and back for each call. The staging catalog answered in about 0.2 s from the development machine on 2026-12-23; measure from Singapore before deciding the region.

The order to create these in, the settings each one needs, and how to move DNS and roll back: [cutover-runbook.md](cutover-runbook.md).
