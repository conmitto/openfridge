# Stage 2: card payments, modules, pricing and sign-up

Written 2026-12-30 on the `feat/dock-optimizer-backend` branch (PR #3). Items 1 and 3 are built on
this branch. Items 2 and 4 touch Dock Optimizer accounts and billing, so they are proposals waiting
for a yes.

## 1. Pay by card beside staff passes

**Built.** The old app's pattern comes back with one change: the sale is recorded in Dock Optimizer,
not in a local sales table.

- The server prices the basket from Dock Optimizer's catalog for that kiosk. The browser's total is
  never used. An item with no price can't be bought by card.
- `POST /api/kiosk/card` stores the basket on a tap session and creates a PaymentIntent in the
  catalog's currency. Its metadata holds only the kiosk and session ids.
- `POST /api/kiosk/card/confirm` retrieves the PaymentIntent, refuses unless it has `succeeded` and
  belongs to this kiosk and session, then posts the take with `consumerId` 0 and
  `payment: { reference: pi_…, provider: "stripe" }`. Dock Optimizer files it against the
  location's "paid at" person. The take's idempotency key is the session's, so a second confirm
  replays the first take instead of recording another. That replaces the old `recorded: "1"`
  metadata flag.
- Undo on a card receipt hands the stock back in Dock Optimizer, then refunds the payment in Stripe,
  each with its own idempotency key. If the refund fails, the kiosk says so and a retry repeats both
  steps safely.
- If Dock Optimizer's total differs from what was charged (a price changed in the seconds between),
  the server logs both figures. It does not adjust the charge.

**The 5% fee is not charged by the app.** Where it is taken depends on whose Stripe account the money
lands in:

| | A. Our Stripe account | B. Operator's account through Connect |
| --- | --- | --- |
| Who holds the money | Conmitto, which pays the operator out | The operator. Stripe pays them directly |
| How we take 5% | Keep it when we pay out | `application_fee_amount` on each payment |
| Refunds, disputes | Ours to handle and absorb | The operator's (direct charges) |
| Licensing and tax | We are collecting money for others: in Singapore that may need a payments licence, and the GST questions are ours | Stripe does onboarding and KYC; we invoice only our fee |
| Work | None beyond what is built | Onboarding link per operator, account id on the org, `stripeAccount` header on every call, webhooks for account status |
| Payout timing | Ours to run, manual at first | Stripe's schedule |

**Recommendation: B, Connect with direct charges, once a second operator signs.** A is fine for one
pilot run by us, but holding other businesses' sales money is the part we should not grow into.
What's built here keeps both open: the only Stripe calls are in `src/lib/stripe.ts` and the two card
routes, and adding `stripeAccount` later is a small change there.

## 2. Pricing, and Inventory Manager without a separate subscription

The three plans (5% of card sales, $1 per set-up user a month, or $0.25 per tap session) are billed
by Conmitto in USD. Nothing about them has to live in Dock Optimizer. Open Fridge can count all three
from its own data and Dock Optimizer's statement: card sales from `settlement: paid`, users from the
staff list, tap sessions from `TapSession`.

**What blocks it today.** Dock Optimizer's kiosk gate (`InventoryKioskGateFilter`) answers 402 once
the org has no live Inventory Manager subscription.

**Smallest fix: no code.** `FeatureToggleService.HasActiveSubscriptionAsync` already treats a
`Subscriptions` row with `FeatureName = 'InventoryManager'`, `Status = 'active'` and no Stripe
subscription id as live. One such row per operator org grants Inventory Manager for as long as the
row is active. Ending the partnership means setting it to `canceled`.

Before doing that, check two things:

1. Billing pages and revenue reports must not count a $0 row with no Stripe id as a paying customer.
   This needs a read of the billing views; I haven't done it.
2. Who writes the row: a superadmin by hand for now. If there are more than a handful of operator
   orgs, add a superadmin action that writes it with a note, not a new tier.

"Basic" Inventory Manager would need a tier, and none exists: the gate is on or off. I suggest
including all of Inventory Manager until a reason to cut it down shows up.

## 3. Modules on or off per org

**Built.** Settings live in Open Fridge's own database, on `Org`:

| Setting | Default | What it does |
| --- | --- | --- |
| Staff passes | on | The idle screen takes a tap. Off: no pass reader is listened to |
| Pay by card | off | The idle screen offers "Pay by card". Needs Stripe keys on the server |
| Camera | off | The face-detection greeting on the idle screen |
| Smart lock | off | Calls the lock adapter after a take. A stub today; see `docs/smart-lock.md` |

At least one of staff passes or card must be on. The per-kiosk camera switch is replaced by the org
setting (migration `20261230_org_modules`, which keeps the camera on for an org that had it on for
any kiosk).

**Why Open Fridge and not Dock Optimizer.** These are the kiosk's own choices. Putting them in
Dock Optimizer would mean kiosk-specific columns or settings there, which breaks the rule that
nothing in Dock Optimizer knows about Open Fridge. Dock Optimizer already sees what matters to it:
how each take was settled and how the person was identified.

## 4. Sign-up

**Proposed, not built.** Today an operator account is created by hand.

1. "Get started" on the home page goes to `/signup`: name, work email, organization name.
2. The email link signs them in and creates the Open Fridge org with them as owner. This is the same
   email sign-in as `/login`, with no passwords.
3. Setup then asks for the Dock Optimizer connection, in one of two ways:
   - **They already use Dock Optimizer:** the existing flow. Make a staff-list key and kiosk keys
     there and paste them here.
   - **They don't:** a link to Dock Optimizer's own sign-up, which comes back to Setup. They make the
     keys there.

Open Fridge never creates a Dock Optimizer org itself. Doing that would need an org-creation API
for partners, which Dock Optimizer doesn't have and which would be a much bigger thing to secure.
The cost is one extra sign-up for the operator. With item 2's subscription row, a superadmin turns
on Inventory Manager and kiosks for the new org.

For the home page: merging main after PR #5 lands brings its `page.tsx` and `home.css`, and "Get
started" points at `/signup`.

## Portability

Nothing here depends on Azure. The app is still one container plus SQL Server. Stripe is reached
with keys from the environment: `STRIPE_SECRET_KEY` and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`.

## Found while building (2026-12-30)

- **Cards only.** The PaymentIntent allows `card` only, which includes Apple Pay and Google Pay. With
  automatic methods on, Stripe offered bank debits, Klarna, Cash App and Link's "save my
  information", which redirect away or ask for an email on a shared screen. In the browser pane,
  the form still drew Bank and Klarna tabs for a card-only intent, and I couldn't find out why from
  Stripe's docs. The server is what decides: such a payment can't be confirmed against this intent.
  Check it on a real iPad.
- **A payment that goes through but isn't recorded.** This happens if the screen dies between
  Stripe saying yes and the confirm call. The next tap or card basket at that kiosk now finds the
  paid session and records it. A kiosk that never gets used again still leaves it unrecorded. A
  Stripe webhook (`payment_intent.succeeded`) would close that gap. It needs a public URL, so it
  waits for hosting.
- **A bug fixed along the way.** In SQL Server a UNIQUE constraint allows only one NULL, so a second
  unpaired kiosk couldn't be saved. It's now a filtered unique index (in migration
  `20261230120000_org_modules`).
- **Verified on the local kiosk against staging, Stripe test mode:**
  - The card basket was priced by the server, and the PaymentIntent was ready 1.3 s after Pay (one
    run).
  - The payment was made with Stripe's test card from the server. The browser pane can't type into
    Stripe's card frame, so I couldn't fill the form there.
  - The confirm recorded take 140, `settlement=paid` with the PaymentIntent as reference, against
    the location's "paid at" person. A second confirm replayed take 140.
  - Undo returned the stock and refunded US$1.50 in Stripe.
  - The camera greeting is not tested: the browser pane blocks the camera.

## Next merge of main into this branch

Main has PR #5 and PR #6 (home page, live demo embed, demo tracking). When merging:

- **Main's version wins:**
  - `src/app/page.tsx`, `src/app/home.css`
  - `src/components/HeroStory.tsx`, `src/components/LiveDemo.tsx`, `src/components/kiosk/DemoShell.tsx`
  - `src/lib/demo.ts`, `src/lib/track.ts`
  - `src/components/Analytics.tsx`: PostHog only; GA4 is gone.
- **`src/lib/site.ts`:** keep main's `https://www.open-fridge.com` (the apex redirects to www) and add
  this branch's `PRIVATE_PATHS`.
- **`public/llms.txt`:** keep main's version, which describes card and staff pass. Add the
  Dock Optimizer setup facts only if they are still true.
- **`robots.ts`, `sitemap.ts`:** already match main.
- **Search Console:** the verification meta tag on the home page verifies
  `https://www.open-fridge.com/`. It must stay after cutover.
- **Crawler files:** this branch has no auth middleware. Each page checks sign-in itself, so
  `/robots.txt`, `/sitemap.xml`, `/llms.txt` and `/.well-known/` are public. Keep it that way if
  middleware is ever added.
- **"Get started"** points at `/signup` once that exists (item 4).
- **Demo kiosk, before cutover:** the home page embeds a demo kiosk (`DEMO_MACHINE_ID`, wrapped by
  `DemoShell`, with `?embed=1` inside the page), and analytics follow it. The new app needs an
  equivalent: a demo kiosk that needs no pairing cookie and writes nothing to a real org. Without
  it, the home page's demo section breaks. Not built yet.
