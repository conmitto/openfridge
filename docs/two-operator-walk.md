# Two operators from a cold start (walk of 2026-12-30)

Local Open Fridge (this branch) against Dock Optimizer staging, Stripe in test mode. Screenshots are
in the session notes folder `two-operator-walk/`, not in the repo.

- **Operator 1, a staff pantry.** One fridge, staff passes, staff list from a CSV. Run in QA org 195,
  which already had the Inventory Manager trial and the kiosk toggle on.
- **Operator 2, card only.** Three fridges at three sites. Run in a new staging org signed up for
  the walk: Harbour Vending QA 1230, org 259.

## What each operator did, and where

Counts are from the scripts that drove each screen. An input is a field typed or picked; a paste of
a key counts as one input.

| | Operator 1 (existing DO org) | Operator 2 (new DO org) |
| --- | --- | --- |
| **Inside Dock Optimizer** | 3 screens, 26 inputs, 8 clicks | 10 screens, about 88 inputs, about 26 clicks, plus one step only Conmitto can do |
| **Inside Open Fridge** | 7 screens, 8 inputs, 8 clicks | 6 screens, 13 inputs, 9 clicks |

Both also opened one sign-in email for Open Fridge. Operator 2 also opened one verification email for
Dock Optimizer.

Operator 1 in DO:
- Manage locations: add the fridge (1 input).
- Add Item, once per item: 4 items, each with SKU, name, list price, quantity and location.
- Kiosks: a kiosk key and a staff-list key.

Operator 2 in DO, from nothing:
- Sign up: 8 inputs, verify by email, then sign the platform agreements.
- Inventory says Inventory Manager "isn't turned on". Billing & Plan: start the trial. Its listed
  price is $1,000 a month.
- Kiosks then returns a 404. The kiosk toggle is SuperAdmin only and default off, so the operator
  has to ask Conmitto.
- Storage locations need a facility, and the only way to add one is the dock "Set up your first
  site" form: name, address, city, state, ZIP and dock doors, once per site. Each site starts a dock
  scheduling trial with appointment types and a booking page that a vending operator will never use.
- Manage locations: one per site. Then Add Item 7 times, because each SKU is added again at each fridge.
- Kiosks: 3 kiosk keys and a staff-list key.

In Open Fridge, both operators did the same short list: sign in, name the org and pick a currency,
paste the keys, then pair the iPad with an 8-character code. Operator 1 also imported the staff CSV
(5 added) and pulled the statement CSV. Operator 2 switched passes off and card on.

## Where an operator trips, in order

1. **Inventory Manager is off for a new org**, and the message points to billing, where the module
   costs $1,000 a month. The trial starts with one click and no card.
2. **The kiosk toggle can't be turned on by the operator.** Kiosks returns a 404 until Conmitto
   switches it on. In the SuperAdmin console the switch sits behind a password check and a browser
   confirm box.
3. **A fridge needs a dock site.** "Skip for now" leaves the operator with nowhere to put a storage
   location. The site form asks for dock doors and starts a scheduling trial. After the third site
   the page reads "Site 4 of 3".
4. **A "Welcome to Dock Optimizer" tour dialog** covers Add Item on a new org until it is dismissed.
5. **Add Item has about 30 fields.** The kiosk price is the field labelled "List Price", and
   nothing on the form says the kiosk uses it.
6. **A price can't be changed on the item's Edit page.** It is greyed out there. The operator has to
   follow "Edit name, SKU and supplier details for every location", then "Edit for all", and the
   price is the last field. That's 4 screens for a price change, and the link doesn't mention price.
7. **A card-only operator still needs a staff-list key** before Open Fridge shows a statement, and
   "Staff and passes" stays in the menu with passes off.
8. **The statement is written for staff.** Card sales show as a person per fridge ("PAID-31, Paid at
   Lobby fridge") under Staff ID and Cost centre, counted as "1 people". Neither the screen nor the
   CSV carries the Stripe payment reference, so a card sale can't be matched to its charge from the
   statement. DO's own statement page does split "Paid at a kiosk" from "On account".
9. **In org 195 the statement is the whole org's.** Operator 1's statement listed 12 people,
   including takes from DO's own self-serve screen and other QA kiosks. That is right for one org
   and one operator, and wrong for an org that runs other kinds of stock beside the fridge.
10. **The card form**, in a real browser, shows Bank and Klarna tabs and a Link box, "Save my
    information for faster checkout", that asks for an email and phone number. The PaymentIntent
    is card only (`payment_method_types: ["card"]`, checked), so I can't explain the tabs. The Link
    box doesn't belong on a shared kiosk. On an 812-pixel-tall screen, Pay sits below the fold.

## What held

- **Stock stays per fridge.** The same three SKUs at three fridges keep their own counts. A US$4.00
  card sale at the lobby fridge moved only the lobby's stock (cola and water 6 to 5). The undone
  US$2.00 chips sale put the chips back (4).
- **Card sale, undo and refund from the real Stripe form** (your Chrome, test card 4242): paid
  US$4.00 and kept it, paid US$2.00 and undid it. "Undone. Your card has been refunded." Both
  PaymentIntents succeeded; the undone one's session is marked undone.
- **Replay.** The same idempotency key twice gives the same take (201, then 200 with take 154). The
  same key with a different basket is refused (409). Pressing Done twice on the iPad recorded one take.
- **Isolation.** A kiosk key can't take another location's SKU, even when the body names that
  location (422). Org 259's key can't name org 195's person or return org 195's take (404). Org
  195's key can't take org 259's SKU (422). A staff-list key can't read a catalog, and a kiosk key
  can't read the staff list (403 each).
- **A deleted item keeps its history.** Mei Tan's Kopi takes stay on the statement after Kopi was
  deleted in DO.
- **DO down.** Every Open Fridge page answers in about 200 ms with "Can't reach the inventory
  system." A tap fails in about 1.6 s. Nothing hangs.
- **Repriced mid-basket, pass mode.** The basket showed US$1.10 and the receipt showed DO's new
  US$0.95. The statement uses the price DO recorded.

## Fixed on the branch

- `d80880d`
  - When DO refuses a basket (sold out, item removed), the fridge reloads its shelf, drops what is
    gone, caps what ran low, and names the item ("Kaya toast pack isn't stocked here", not
    "FC-KOPI isn't stocked here").
  - When the item list can't load, the fridge says "This fridge is offline" instead of inviting a
    tap, and retries every 30 seconds. It came back by itself 12 s after DO did.
  - The statement CSV wrote an undo's -1 and -2 as text (`'-1`), so a spreadsheet couldn't add
    them up. Numbers now go out as numbers; text still keeps its formula guard.
- `d949387`
  - A revoked key used to read "offline, it will come back by itself". Now the fridge says "This
    fridge is closed" and asks for the facility manager.
  - The Kiosks page checks each key and flags a refused one.
  - A kiosk's key can be replaced in place, and the screen stays paired. Before, the only way out
    was Remove, which unpaired the iPad. A key for a different location is refused.
  - `link-keys` does the same for a kiosk name that already exists.

Tests: 60 pass, including new ones for the basket, the CSV numbers and key replacement. tsc is clean.
eslint is clean on the changed files; the one error left is in `WebcamFeed.tsx`, which I didn't touch.

## Needs a decision

1. **The card charge and the DO record can disagree.** Open Fridge prices the basket when it opens
   the PaymentIntent, and DO prices the take when it is recorded. A reprice in between means the
   card is charged one amount and the statement shows another. Today this is only logged
   (`card.ts`, "charged … Dock Optimizer recorded …"). Options: DO accepts the charged unit prices on
   a paid take, or Open Fridge re-prices at confirm and refunds the difference.
2. **What a vending operator has to switch on in DO.** Needed today: Inventory Manager ($1,000 a
   month list), a SuperAdmin-only kiosk toggle, and a dock site per fridge location that also starts
   a scheduling trial. A kiosk tier, or a site without dock doors and appointment types, would cut
   about half of operator 2's DO steps.
3. **Price changes.** Either the item's Edit page explains where the price lives, or kiosk prices
   get their own short screen.
4. **Statement for card sales.** Label by fridge and payment, not by person, and carry the Stripe
   reference. Separately, decide whether an org's statement should be scoped to the storage
   locations behind an operator's kiosks.
5. **Link on the kiosk card form.** Turn Link off for kiosk payments: in the Stripe Dashboard's Link
   settings, or in code if the Payment Element allows it. Also find out why Bank and Klarna tabs show.
6. **A basic inventory screen in Open Fridge, or a DO account?** On this walk, operator 1 spent 3
   DO screens and operator 2 spent 10 plus a call to Conmitto. Most of operator 2's cost is DO
   setup meant for docks, not inventory. Fixing items 2 and 3 above narrows the gap a lot before
   Open Fridge needs its own stock screen.

## Data left on staging

- Org 195:
  - new location "FoodCraft staff fridge" (30), with items FC-KAYA (deleted), FC-KOPI (deleted),
    FC-YAKULT and FC-APPLE
  - 5 staff FC-001 to FC-005, with test passes linked
  - takes up to 154
  - kiosk key "FoodCraft fridge iPad" revoked; "FoodCraft fridge iPad (2)" and "FoodCraft Open
    Fridge staff list" live
- Org 259, Harbour Vending QA 1230:
  - one admin login, made for the walk; its details are kept outside the repo
  - agreements signed as "Harbour Vending QA test account"
  - Inventory Manager and dock scheduling trials running; InventoryKiosk on
  - 3 sites (facilities 117 onward), 3 fridges (31 to 33), 7 stock rows, 3 kiosk keys and a
    staff-list key
- Stripe test mode: one kept US$4.00 charge, and one US$2.00 charge that was refunded.

## Follow-up the same day (a114110)

- **Card charge and statement.** Each card line now carries the unit price the card was charged. The
  take sends it to DO, and the receipt shows it. DO ignores the field until it is changed to record it
  (take 165: sent US$2.50, recorded US$2.75 after a reprice), so until then the statement can still
  differ, and the server logs it.
- **Statement.** It is split into "On account" by person and "Card sales": one row per Stripe payment,
  named by fridge, with any refund. The CSV gains Paid by, Fridge, Payment reference and Take columns.
- **Link off** on the card form (`wallets: { link: "never" }`). Checked in a real browser: the Link box
  is gone, and so are the Bank and Klarna tabs, so they were coming in through Link rather than from
  the card-only PaymentIntent. Pay now sits above the fold.
