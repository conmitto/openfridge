# Open Fridge sign-up and setup

A spec to react to before most of it is built. It covers the flow an operator follows from "sign up" to
a working fridge. It also says which steps run on today's Dock Optimizer keys and which wait for the
DO work in progress, and how "C" (Open Fridge creating the DO org itself) fits without a redesign.

The walk of 2026-12-30 (`docs/two-operator-walk.md`) is the baseline. There, the staff pantry
operator used 3 DO screens and 7 Open Fridge screens. The card operator used 10 DO screens, needed
Conmitto to flip a switch, and then used 6 Open Fridge screens.

## The shape

One account step, then a setup checklist. Each step is its own short screen, and the checklist shows
what is done, what is skipped and what is next. Nothing after the account is required to reach the
dashboard. A skipped step stays on the checklist until it is done, and the checklist folds away once
the first fridge has recorded a take.

```
┌ Set up FoodCraft Pantry ───────────────────────────────┐
│ ✓ Who runs this fridge     Business · Singapore · SGD  │
│ ✓ How people get items     Staff pass                  │
│ ✓ First fridge             Level 3 pantry              │
│ → What's in it             Add items          [Start]  │
│   People                   Staff list         [Start]  │
│   Pair the iPad                               [Start]  │
│                                 Skip for now → dashboard│
└────────────────────────────────────────────────────────┘
```

Every step does its work through a Dock Optimizer method: an API call with the org's DO key, and later
the same methods DO exposes as MCP tools. Conmitto, or the operator's Claude or ChatGPT, can do any
step through those tools, and the checklist shows it done when they have. Open Fridge never writes
DO's data another way.

## The steps

### 1. Account

Name and work email. The email carries a sign-in link, and clicking it confirms the address and signs
the operator in. "Continue with Google" stays where it is configured.

**Decided 2026-12-30: no password for now.** Akash would take a password if it made sign-in
safer, but not at the cost of getting operators to the value quickly. It doesn't make it safer:
- An emailed link proves the operator controls the inbox on every sign-in. A password adds no proof
  beyond that, because a password reset goes to the same inbox.
- A password brings risks the link doesn't have: reused passwords, credential stuffing, and a hash
  store for Open Fridge to protect.
- It also adds a field, password rules, and a reset flow on the first screen.

What does add safety is a second factor or SSO, and Google sign-in is already there. If a password
is wanted later, it is an added credentials provider plus a reset email, and no other step changes.

**www.** The sign-in link is built from `AUTH_URL`. In production that is
`https://www.open-fridge.com`, and the apex domain redirects to www before any auth page, so the link,
its cookie and the page that opens it are on one host. On `main` the confirm link is built from
`window.location.origin` and must also be allowed in Supabase's redirect list, which is the likely
reason it failed on www.

### 2. Who runs this fridge?

```
┌ Who runs this fridge? ─────────────────────────────────┐
│ ┌──────────────────────┐  ┌──────────────────────────┐ │
│ │ A business           │  │ A nonprofit              │ │
│ │ Office pantry, café, │  │ Charity house, food bank,│ │
│ │ shop, vending        │  │ shelter                  │ │
│ └──────────────────────┘  └──────────────────────────┘ │
│ Organization name  [FoodCraft Pantry             ]     │
│ Country            [Singapore               ▾]         │
│                    Prices in SGD. You can change this. │
│                                          [Continue]    │
└────────────────────────────────────────────────────────┘
```

- **Three inputs.** The country sets the currency (Singapore → SGD, Malaysia → MYR, United States →
  USD and so on). The operator can change the currency later on Setup.
- **Stored on the Open Fridge org as `kind` (business | nonprofit) and `country`.** In C it is passed
  to DO as `Company.IsNonprofit`. Before C, the DO org already exists and keeps its own flag. Open
  Fridge then just shows the DO value beside its own on Setup, so a mismatch is visible.
- **Nothing else.** No EIN, no address and no phone. The org type changes words and defaults, not
  Open Fridge's price.

### 3. How do people get items?

```
┌ How do people get items? ──────────────────────────────┐
│ [■] Pay by card        5% of card sales, plus Stripe's │
│                        fee                             │
│ [■] Staff pass         $1 per user a month, or $0.25   │
│                        per tap session                 │
│ [ ] Free, we just track what's taken   (nonprofits)    │
│                                          [Continue]    │
└────────────────────────────────────────────────────────┘
```

- **Business:** card, pass, or both. Default is pass.
- **Nonprofit:** card, pass or free. Default is free.
- **"Free" can combine with pass** (guests or staff tap a card and take, with nothing billed) or stand
  alone (anyone takes and taps Done).
- **Prices** are the same for everyone, with no nonprofit discount anywhere.
- **Per user is per month** (decided 2026-12-30).
- **What this sets:** the kiosk modules that exist today (`passesEnabled`, `cardEnabled`), plus a new
  `freeEnabled`. Camera and lock stay on Setup as extras and aren't asked here.

**Free mode today.** A DO take needs a person unless it is paid. Until DO has a free settlement, Open
Fridge creates one "Guests at {fridge}" person per fridge through the staff-list key and records
anonymous free takes against it, with `identifiedBy: "none"`. The statement calls those lines
"value taken", not an amount owed. A DO `settlement: "free"` would make that cleaner; it is listed in
the DO asks below.

### 4. First fridge

Two inputs: a name ("Level 3 pantry") and where it is ("FoodCraft, 1 Raffles Place, level 3"). One
click creates the storage-only site and its location in DO, then the kiosk record in Open Fridge.
"Add another fridge" stays on the step, and on the dashboard, for operators with several fridges.

- **Today:** DO can't create a site or location for an API caller, so this step links to DO's Manage
  locations. The operator then joins the fridge to Open Fridge with DO's pairing code (step 8). The
  pasted kiosk key goes away as soon as DO's code exchange exists.
- **With the DO work in progress:** one call creates a storage-only site and location, with no dock
  doors and no scheduling trial.

### 5. What's in it

```
┌ What's in Level 3 pantry? ─────────────────────────────┐
│ Paste rows from Excel or Google Sheets, or upload CSV  │
│ ┌────────────────────────────────────────────────────┐ │
│ │ Kopi (canned)    1.20   10                         │ │
│ │ Yakult           0.80   12                         │ │
│ └────────────────────────────────────────────────────┘ │
│ Template: name · price · how many · SKU (optional)     │
│ · expiry (optional)                                    │
│ ─ Check ─────────────────────────────────────────────  │
│ 2 new items · 22 units · all priced        [Add them]  │
│ Or type one: [name] [price] [how many]     [+ Add]     │
└────────────────────────────────────────────────────────┘
```

- **Pasting cells covers Excel, Google Sheets and Numbers** without an Excel library or a Google
  sign-in; tabs and commas are both read. A CSV upload and a template download sit beside it. I
  recommend this over a true `.xlsx` reader. If Akash wants `.xlsx` files read directly, that adds a
  parser dependency.
- **Price** is required for card and optional otherwise. For nonprofits the column is headed "Value
  (optional)".
- **SKU** is made from the name when left blank, and is shown so the operator can change it.
- **The check step** shows what will change before anything is written: new items, items that exist
  and will be restocked, and rows that will be skipped and why.
- **Today:** DO has no item-creating method for Open Fridge's keys, so this step shows the fridge's
  current items (read with its kiosk key) and links to DO's import with the template. When DO's
  method lands, "Add them" writes through it and nothing else on the screen changes.

### 6. People (only if staff pass is on)

The staff list CSV, as today, with one change the walk earned: **preview before apply.** The file is
read and compared with DO's list first: "5 to add, 1 to update, 2 to make inactive". It is written only
after Apply. Skip is always there. For nonprofits the step is titled "Guests and staff".

### 7. Payments (only if card is on)

- **Who sees it:** businesses who chose card, and nonprofits who chose card.
- **Today:** card payments run on Open Fridge's Stripe account in test mode. The step says so and has
  nothing to fill in.
- **Later:** Stripe Connect onboarding goes here. It is a separate piece the user has said comes
  later, ideally reusing Conmitto's Stripe setup. The step is the slot for it, and the flow doesn't
  change when it arrives.

### 8. Pair the iPad

On the iPad, open `www.open-fridge.com/kiosk` and type the code shown here. It is the same screen as
today (8 characters, 10 minutes).

When DO's pairing-code exchange exists, this one code also fetches the fridge's DO kiosk key: Open
Fridge asks DO for a code for that location, and the kiosk's server exchanges it once. The operator
never sees or pastes a key. Before C, an operator who made the code in DO types it into "Add a fridge"
instead. Waiting on the DO session's written contract.

### 9. Done: the dashboard

```
┌ FoodCraft Pantry ──────────────────────────────────────┐
│ Today: 14 takes · S$11.20                              │
│ Fridges                                                │
│  Level 3 pantry   paired · last take 10:42   2 low     │
│  Level 7 pantry   not paired             [Pair iPad]   │
│                                   [+ Add another fridge]│
│ Running low: Yakult (2 left), Apple (0)                │
│ This month's statement →                               │
│ Your inventory runs on Dock Optimizer.                 │
│                               [Open in Dock Optimizer] │
└────────────────────────────────────────────────────────┘
```

- **Today's takes** are read from the month's statement and cut to today in the org's time zone.
- **"Running low"** uses the catalog's available count. Until DO puts each item's restock point in
  the kiosk catalog, "low" means 2 or fewer. That's a DO ask.
- **"Your inventory runs on Dock Optimizer"** appears once, here, not on every page.

## Offering more only when it is needed

Offers appear inline, on the step or dashboard row where the need shows, never as banners. Each one
says what it adds, opens DO to do it, and changes nothing about the kiosk. Nothing is charged without
the billing admin's own step in DO, and the free kiosk tier stays free.

| When | Offer |
| --- | --- |
| An import has expiry dates | Lots and expiry dates, so the oldest stock is used first (part of Inventory Manager) |
| An item hits zero twice in a month, or the operator opens Running low | A restock list and purchase orders |
| A second fridge stocks the same items | Central stock and transfers between fridges |

## Words for nonprofits

| Business | Nonprofit |
| --- | --- |
| Staff | Guests and staff |
| Price | Value (optional) |
| Monthly statement | What was taken this month |
| Sales, amount | Value taken |

Sales words appear only on the card lines of a nonprofit that chose card.

## C: Open Fridge creates the DO org

Account and "Who runs this fridge?" become the moment Open Fridge creates the DO org:
- name, country and currency, `IsNonprofit`
- the free kiosk tier
- an admin user with the operator's email

DO returns an org setup key. Open Fridge keeps that key encrypted, as it keeps kiosk keys today, and
every later step calls DO with it. The DO admin user gets DO's own email to set a password or use
SSO, for when they press "Open in Dock Optimizer".

Before C, an operator who already has a DO org links it with one key, or with the DO tool that hands
Open Fridge a key. From that point the steps are identical. That is why C doesn't need a redesign:
only where the setup key comes from changes.

## What Open Fridge needs from Dock Optimizer

All through the DO session, not built here:

1. **An org setup key or scope** that can do steps 4 to 8: create a storage-only site and location,
   add items with prices and stock (with a check-only mode for the preview), preview and apply a
   staff list, set the currency, and issue a pairing code for a location.
2. **The pairing-code exchange contract** (already promised).
3. **For C, create an org** with name, country, currency, `IsNonprofit`, the free kiosk tier and an
   admin user, returning the setup key. This needs a Conmitto platform credential, not an org key.
4. **A free settlement on takes** (`settlement: "free"`, person optional), so free fridges need no
   "Guests" person.
5. **Restock point in the kiosk catalog**, for "running low".
6. Already sent: the charged unit price on paid takes (`do-change-paid-take-prices.md`).

## Build order on the branch

Each step works on today's keys, and each later gets its DO call without changing its screen.

1. Account with a name field, the apex-to-www redirect, and `AUTH_URL` documented.
2. "Who runs this fridge?" with `kind`, `country` and currency from the country.
3. "How do people get items?" with free mode and its Guests person.
4. The setup checklist, with skip and resume.
5. Staff list preview before apply.
6. "What's in it": paste, check and template. It writes once DO's method exists, and until then
   links to DO's import.
7. Dashboard: fridges, today's takes, running low, and the one Dock Optimizer line.
8. Nonprofit words throughout.

Steps 4 (fridge) and 8 (pair) keep today's key linking until DO's site and pairing-code methods land.

## Predicted counts

Predicted, not measured, and they assume DO's methods exist. Both start from nothing.

| | Walk (measured) | This flow (predicted) |
| --- | --- | --- |
| Staff pantry | DO 3 screens, 26 inputs · OF 7 screens, 8 inputs | DO 0 · OF 9 screens, about 11 inputs |
| Card, 3 fridges | DO 10 screens, about 88 inputs, plus a Conmitto step · OF 6 screens, 13 inputs | DO 0 · OF 9 screens, about 18 inputs |

How the predictions are counted:
- **Staff pantry:** name and email (2), org type, name and country (3), mode (1), fridge (2), one paste
  of items (1), staff CSV (1), pairing code (1).
- **Card operator:** the same, without people, plus 2 more fridges (4), their items (2) and 2 more
  pairing codes (2).
- **Screens, both:** account, the email, who runs it, how people get items, fridge, items, people or
  payments, pair, dashboard.

Before the DO methods exist, both operators still do the DO screens from the walk for locations and
items, so the gain before then is mostly in words, defaults and the preview.

## Built so far (2026-12-31)

Walked locally against DO staging with two new operators, a nonprofit in Singapore and a business in
Malaysia, plus the two operators from the first walk. Each new operator reached the checklist in
6 screens, 5 inputs and 5 clicks (sign-up, the email, who runs it, how people get items, the checklist,
the dashboard).

- **Sign-up** with name and work email. The name waits in a short-lived cookie until the emailed
  link signs the person in. The bare domain redirects to www, and the runbooks set `AUTH_URL` to www.
- **Who runs this fridge?** Business or nonprofit, the name, and the country, which sets the currency.
- **How do people get items?** A business defaults to pass and a nonprofit to free. The prices shown
  are the ones above; free mode shows none, because it has no price yet.
- **The checklist** is worked out from what exists, so a step done in DO or by an agent shows as
  done. Orgs from before this change count as having answered, and go straight to it.
- **Free taking at the kiosk.** "Start" opens the basket with no prices, and the receipt says
  "Nothing to pay", with Undo. The first free take makes a "Guests at {fridge}" person in DO with the
  staff-list key (external staff ID `GUESTS-{location}`). A whole-list staff import keeps that person
  active. Checked in DO: takes 169 and 170 were recorded against it, and 170 was handed back by Undo.
- **Nonprofit words** in the sidebar and on setup.

Still to build: item paste and check (waits on a DO method; the step shows each fridge's items and
links to DO's import), the staff list preview, the dashboard, and nonprofit words on the statement,
where guest takes still appear under "On account".
