# Cutover runbook: open-fridge.com from Vercel and Supabase to Azure

Written 2026-12-24, before any Azure resource exists. Everything here that can run without Azure has been run; the rest is a checklist for the day the resources are approved. Resource names and the reasons for them are in [azure-resources.md](azure-resources.md).

## Where things are today

| Thing | Where | Checked |
| --- | --- | --- |
| Domain registrar | GoDaddy. Registered 2026-02-22, **expires 2027-02-22** | `whois`, 2026-12-24 |
| DNS | GoDaddy (nameservers `ns37.domaincontrol.com`, `ns38.domaincontrol.com`). Changed in the GoDaddy dashboard; there is no CLI access | `dig NS`, 2026-12-24 |
| `open-fridge.com` | `A 216.198.79.1` (Vercel), TTL 600 s. Vercel redirects it to `www` | `dig @ns37.domaincontrol.com` |
| `www.open-fridge.com` | `CNAME open-fridge.com`, TTL 3600 s. Served by Vercel | same |
| Mail records | None: no MX, no TXT | same |
| App | Vercel project built from `main` (the Supabase version) | `Server: Vercel` header |
| Data | Supabase (the demo: machines and profiles from the old app) | |

Write down the two DNS records above exactly before changing anything. They are the rollback.

## What is already proven without Azure

| Piece | Where | Result |
| --- | --- | --- |
| Container image | `apps/operator-portal/Dockerfile`, built by `.github/workflows/portal-image.yml` on every PR and on `main`, pushed to `ghcr.io/conmitto/openfridge-portal` | Local build 48 s, 450 MB; serves `/`, `/login`, `/robots.txt`, `/sitemap.xml`, `/llms.txt` |
| Database setup | `apps/operator-portal/prisma/sql/create-users.sql`, `scripts/db-migrate.sh` | `scripts/prove-migrations-local.sh` on SQL Server 2022 in Docker: an empty database migrated as `openfridge_migrate`, then again with nothing to apply; 9 tables plus `_prisma_migrations`; `openfridge_app` reads and writes and is refused `CREATE TABLE` |
| Visitor counting | `src/components/Analytics.tsx` (from main, #4) | Loads only on `open-fridge.com` and `www`, never on `/kiosk`, session recording off |
| Search engines | `src/app/robots.ts`, `src/app/sitemap.ts`, `public/llms.txt`, `X-Robots-Tag: noindex` in `next.config.ts` | Only `/` is in the sitemap; `/kiosk`, `/api`, `/login` and the portal pages send `noindex` |

## Settings and secrets

Names only. No value belongs in this repository, a PR or a chat.

| Name | Secret | What it is | Where the value comes from |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes | The app's connection string, as `openfridge_app` | Azure SQL server `openfridge-sql`, database `OpenFridge`; password set when `create-users.sql` runs |
| `DATABASE_URL` (release only) | yes | The same, as `openfridge_migrate`. Used by `db-migrate.sh`, never given to the app | Same |
| `AUTH_SECRET` | yes | Signs sign-in sessions | `openssl rand -base64 32`, made on the day |
| `AUTH_URL` | yes | `https://www.open-fridge.com`. The bare domain redirects every path to www, so sign-in links must be built on www | Fixed |
| `AUTH_TRUST_HOST` | no | `true`, because Container Apps sits behind a proxy | Fixed |
| `OF_ENCRYPTION_KEY` | yes | Encrypts the stored Dock Optimizer keys | `openssl rand -base64 32`. Back it up: losing it means re-entering every key |
| `BADGE_HMAC_KEY` | yes | Keys the hash of a staff pass | `openssl rand -base64 32`. **Never change it** once passes are linked; back it up |
| `DOCK_OPTIMIZER_BASE_URL` | no | The Dock Optimizer the app calls | Production Dock Optimizer URL; staging's for a test deployment |
| `EMAIL_SERVER`, `EMAIL_FROM` | yes / no | Sends the sign-in link | The email provider chosen in azure-resources.md step 8 |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | no / yes | Google sign-in, optional | A Google OAuth client with `https://open-fridge.com/api/auth/callback/google` as its redirect |
| `SITE_URL` | no | Address used in robots.txt and the sitemap. Leave unset in production; set it on a test host | Fixed |
| `STAFF_KEY`, `KIOSK_KEY` | yes | Only for `npm run link-keys` from a shell | Made per operator in Dock Optimizer, Inventory, Settings, Kiosks |

## Order on the day

Steps 1 to 10 change nothing anyone can see. Open Fridge stays on Vercel until step 11.

1. **Stop Vercel deploying `main`.** In the Vercel project, turn off automatic production deploys (or set an Ignored Build Step that always skips). Merging PR #3 otherwise builds the new app on Vercel with no database, and the live site breaks. The last Supabase deployment keeps serving.
2. Create the resource group, SQL server and database (azure-resources.md steps 1 to 3).
3. Run `create-users.sql` as the server admin, connected to `OpenFridge`, with the two passwords as sqlcmd variables.
4. Add a firewall rule for the machine running the migration, then run `DATABASE_URL='<migrate user>' apps/operator-portal/scripts/db-migrate.sh`. Run it twice; the second run must say "No pending migrations to apply". Remove the rule.
5. Merge PR #3. The workflow pushes `ghcr.io/conmitto/openfridge-portal:main` and a `sha-<commit>` tag. Deploy the `sha-` tag, not `main`, so a later push cannot change what is running.
6. Create the Container Apps environment and app from that image (step 6), with the settings above as secrets and plain values. If the image is private, give the app a pull credential for GHCR (a token with `read:packages` only).
7. Add the environment's outbound IP as a firewall rule on `openfridge-sql` (step 7).
8. Check the app on its own `*.azurecontainerapps.io` address: `/` loads, `/login` sends a link, `/kiosk` asks to pair.
9. In Dock Optimizer production: turn on self-serve kiosks for the operator's org, make one kiosk key per fridge and one staff-list key, and enter them on the new portal's Kiosks and Setup pages. Pair one iPad and do one test take.
10. **Lower the TTLs** at GoDaddy: `open-fridge.com` A and `www` CNAME to 600 s or less. Wait at least an hour (the old `www` TTL) before step 11.
11. **Move DNS** at GoDaddy, using the values Azure shows when you add each custom domain to the container app:
    - `asuid.open-fridge.com` TXT and `asuid.www.open-fridge.com` TXT: the verification ids.
    - `open-fridge.com` A: the environment's static IP, in place of `216.198.79.1`.
    - `www.open-fridge.com` CNAME: the app's `*.azurecontainerapps.io` name, in place of `open-fridge.com`.
    - Bind both names with managed certificates. Decide which one is the main address and redirect the other to it; today `www` is the main one.
12. Check from outside: `curl -sI https://open-fridge.com` no longer says `Server: Vercel`; `/robots.txt` lists the disallowed paths; a pageview appears in PostHog project 441561 within a few minutes.
13. If sign-in mail comes from an `open-fridge.com` address, add its SPF, DKIM and DMARC records at GoDaddy now. There are no mail records today, so nothing conflicts.

## Rolling back to Vercel

Possible for as long as the Vercel project and Supabase exist.

1. At GoDaddy, put the two records back: `open-fridge.com A 216.198.79.1` and `www.open-fridge.com CNAME open-fridge.com`. Remove the `asuid` TXT records only once the rollback is final.
2. With TTLs at 600 s, most visitors are back on Vercel within ten minutes.
3. Vercel still serves the last Supabase deployment, because step 1 stopped new deploys. Nothing in Supabase changed during the cutover.
4. Kiosks paired on the new app stop working on Vercel: the two apps share no pairing or session data. Re-pair them after moving forward again.

## The Supabase demo data

The new app does not read Supabase and nothing is copied across. It starts empty: operators sign in again, their staff list comes from Dock Optimizer, and stock and takes live in Dock Optimizer. The old machines and profiles are demo data from the first version, with no real customer use.

1. Leave Supabase untouched until the rollback window closes (suggested: two weeks with no rollback).
2. Then take a full export (`pg_dump`, or a download from the Supabase dashboard) and keep it with the other company records.
3. Then pause or delete the Supabase project, and remove the Vercel project or leave it with deploys off.

Which of step 3's two, and when, is the owner's call.

## Still open

- The Azure resources themselves (needs a go-ahead and spend).
- Whether `open-fridge.com` or `www` is the main address after the move.
- The email provider for sign-in links.
- Measuring tap latency from Singapore before settling on `centralus`.
- Renewing the domain before 2027-02-22.
