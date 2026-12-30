# Open Fridge portal and kiosk

A staff-pass kiosk for an office fridge. Someone taps their pass on a small reader by the iPad, picks what they take, and the company gets one statement a month by person.

Open Fridge is the screen. **Dock Optimizer keeps the record:** items, sale and cost prices, stock in each fridge, the people on the staff list, every take and the monthly statement live in the operator's Dock Optimizer inventory account. Open Fridge stores only what the screen needs: operator logins, the org's currency, its kiosks, tap sessions and a log of passes linked at a kiosk.

## How the two talk

Open Fridge never reads Dock Optimizer's database. It calls the `/api/v1/kiosk` and `/api/v1/consumers` routes with two kinds of key, both made by an admin in Dock Optimizer under Inventory, Settings, Kiosks:

| Key | Can do | Cannot do |
| --- | --- | --- |
| Kiosk key, one per fridge | Read that fridge's catalog, find a person by pass hash, record a take there | Anything else: other locations, appointments, loads, MCP tools. Its scope can't be widened |
| Staff-list key, one per org | Import people, link and unlink passes, read the monthly statement | Read stock or record takes |

Dock Optimizer also requires its "Inventory: self-serve kiosks" toggle and an active Inventory Manager subscription for the org, and limits each key to 60 calls a minute.

The iPad's browser holds neither key. It holds a device cookie from pairing, and talks only to this server, which looks up the kiosk and calls Dock Optimizer for it.

## The tap

1. The reader types the card number and Enter in a fast burst into a hidden input. A burst with any gap over 80 ms is ignored, so a person typing can't pose as a reader (`src/lib/badgeBuffer.ts`).
2. The server turns the number into `HMAC-SHA256(BADGE_HMAC_KEY, orgId:number)` and asks Dock Optimizer who has that hash. The number itself never leaves this server and is never stored.
3. An unknown pass asks for a staff ID, checks it against the imported list, and links the pass. Three tries per tap and ten new links per kiosk per hour; every link is listed on Staff and passes with an Undo.
4. The take is posted once per tap with an idempotency key made here. If the reply is lost, Done again posts the **first** cart again, so a retry can't record twice or record a different cart.
5. Prices come from Dock Optimizer. The screen sends SKUs and quantities only.

## Running it locally

Needs Docker and Node 22+.

```bash
docker run -d --name openfridge-sql --platform linux/amd64 -e ACCEPT_EULA=Y -e "MSSQL_SA_PASSWORD=<a strong password>" -p 14333:1433 mcr.microsoft.com/mssql/server:2022-latest
```

Create `apps/operator-portal/.env` (it is gitignored):

```bash
DATABASE_URL="sqlserver://localhost:14333;database=OpenFridgeDev;user=sa;password={<the password>};encrypt=true;trustServerCertificate=true"
AUTH_SECRET="<openssl rand -base64 32>"
AUTH_URL="http://localhost:3100"
AUTH_TRUST_HOST=true
OF_ENCRYPTION_KEY="<openssl rand -base64 32>"
BADGE_HMAC_KEY="<openssl rand -base64 32>"
DOCK_OPTIMIZER_BASE_URL="https://staging.dockoptimizer.com"
```

```bash
npm install
cd apps/operator-portal
npx prisma migrate dev
npm run dev -- -p 3100
```

Sign in at `/login`. Without `EMAIL_SERVER` the sign-in link is printed in the server log (development only). Create the org, then either paste the keys on Setup and Kiosks, or store them from the shell:

```bash
STAFF_KEY=do_live_… KIOSK_KEY=do_live_… npm run link-keys -- you@example.com "Level 3 pantry"
```

On Kiosks, make a pairing code, open `/kiosk` on the iPad and enter it.

```bash
npm test          # vitest: reader burst, hashing, encryption, cart rules, tap and enrolment rules
npm run lint
npm run build
```

## Currency

Each org picks the currency its kiosk shows (SGD by default; also USD, MYR, AUD, GBP, EUR). Dock Optimizer stores prices as plain numbers, so the org's currency labels the item prices, the receipt and the staff statement. What Open Fridge charges the operator is separate and in USD; that billing is not built yet.

## Settings

| Name | What it is |
| --- | --- |
| `DATABASE_URL` | Open Fridge's own SQL Server database |
| `AUTH_SECRET`, `AUTH_URL` | Auth.js session signing and the public URL |
| `EMAIL_SERVER`, `EMAIL_FROM` | SMTP for sign-in links. Required in production |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Optional Google sign-in |
| `OF_ENCRYPTION_KEY` | 32 bytes, base64. Encrypts the stored Dock Optimizer keys (AES-256-GCM) |
| `BADGE_HMAC_KEY` | 32 bytes, base64. Keys the pass hash. **Never change it** once passes are linked: every pass would become unknown |
| `DOCK_OPTIMIZER_BASE_URL` | Fixed per deployment. Operators can't point keys at another host |

## Not in this version

- Card, Apple Pay and crypto checkout, the AI agent and the face-detection greeting were removed with Supabase. The camera setting shows a preview only.
- The smart lock (phase 3) is planned as a Dock Optimizer connector rather than code here.
- The pairing-code throttle is in memory, per server instance.
- `WebcamFeed.tsx` still has the lint error it had on `main` (setState inside an effect).
