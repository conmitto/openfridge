import type { Metadata } from "next";
import Link from "next/link";
import "./home.css";
import {
  ArrowRight,
  BadgeCheck,
  Boxes,
  Camera,
  Check,
  CreditCard,
  FileSpreadsheet,
  IdCard,
  Lock,
  Receipt,
  Snowflake,
  Tablet,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Open Fridge | Turn a fridge you own into a self-serve shop or staff pantry",
  description:
    "Open Fridge puts an iPad on a fridge you already own. People tap, take what they want, and pay by card or put it on a monthly statement. Stock counts run on Dock Optimizer's inventory manager.",
  alternates: { canonical: "https://www.open-fridge.com/" },
};

// A full page load, not a client-side link, so analytics never follow a visitor onto the kiosk.
const DEMO_KIOSK = "/kiosk/a1b2c3d4-0001-4000-8000-000000000001";

export default function LandingPage() {
  return (
    <div className="of-page">
      <header className="of-nav">
        <div className="of-wrap of-nav-row">
          <Link href="/" className="of-brand" aria-label="Open Fridge home">
            <span className="of-mark"><Snowflake size={18} color="#fff" /></span>
            <span>Open Fridge</span>
            <span className="of-by">by Conmitto</span>
          </Link>
          <nav className="of-nav-links" aria-label="Main">
            <a href="#how" className="of-hide-sm">How it works</a>
            <a href="#pricing" className="of-hide-sm">Pricing</a>
            <Link href="/login">Sign in</Link>
            <Link href="/signup" className="of-btn of-btn-sm">Get started</Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="of-hero">
          <div className="of-wrap of-hero-grid">
            <div>
              <p className="of-eyebrow">Self-serve fridges, on your own hardware</p>
              <h1>Sell from a fridge you already own, or run a staff pantry, from one iPad.</h1>
              <p className="of-lede">
                Open Fridge puts an iPad on your fridge. People tap, take what they want, and either pay
                by card or put it on a monthly statement. You keep your fridge, your iPad and your stock.
                We add the till, the counts and the paperwork.
              </p>
              <div className="of-cta-row">
                <Link href="/signup" className="of-btn">Get started <ArrowRight size={18} /></Link>
                <a href={DEMO_KIOSK} className="of-btn of-btn-ghost">Try the demo kiosk</a>
              </div>
            </div>
            <KioskMock />
          </div>
        </section>

        <section className="of-section" aria-labelledby="modes">
          <div className="of-wrap">
            <h2 id="modes">Two ways to run a fridge</h2>
            <div className="of-grid-2">
              <article className="of-card">
                <CreditCard className="of-icon" />
                <h3>Pay by card</h3>
                <p>
                  For a shop, a studio or a lobby. People pick items on the iPad and pay by card. Payments
                  run on Stripe, and stock comes off the count once each payment clears.
                </p>
              </article>
              <article className="of-card">
                <IdCard className="of-icon" />
                <h3>Staff pass <span className="of-tag">In pilot</span></h3>
                <p>
                  For an office pantry or a staff canteen. Staff tap their work pass and take what they
                  need. Nobody pays at the fridge. At the end of the month you get one statement, by person,
                  priced in your own currency.
                </p>
              </article>
            </div>
          </div>
        </section>

        <section className="of-section of-alt" id="how" aria-labelledby="how-h">
          <div className="of-wrap">
            <h2 id="how-h">How it works</h2>
            <ol className="of-steps">
              <li className="of-card">
                <Tablet className="of-icon" />
                <h3>Put an iPad on the fridge</h3>
                <p>Any recent iPad on a mount or a stand. Pair it to your account with a short code.</p>
              </li>
              <li className="of-card">
                <FileSpreadsheet className="of-icon" />
                <h3>Load your products</h3>
                <p>
                  Add items one by one, or load the whole list from a spreadsheet: CSV, Excel, or a file
                  downloaded from Google Sheets. Staff lists load the same way.
                </p>
              </li>
              <li className="of-card">
                <Receipt className="of-icon" />
                <h3>People tap and take</h3>
                <p>
                  Every take is recorded against the item and the person or the card. A mistaken tap can be
                  undone from the receipt on screen.
                </p>
              </li>
            </ol>
          </div>
        </section>

        <section className="of-section" aria-labelledby="inv">
          <div className="of-wrap of-split">
            <div>
              <h2 id="inv">Inventory included</h2>
              <p>
                Every Open Fridge account comes with a basic inventory manager, run on Dock Optimizer, the
                logistics platform Conmitto builds for warehouses, carriers and shippers. For now it is
                included in the price.
              </p>
              <ul className="of-checks">
                <li><Check size={18} /> Stock counts that fall as items are taken</li>
                <li><Check size={18} /> Reorder points, with suggested quantities in whole cases</li>
                <li><Check size={18} /> A monthly statement by person, with a CSV download</li>
                <li><Check size={18} /> Count variance, so you can see what went missing</li>
              </ul>
              <p className="of-note">
                Staff passes, statements and the Dock Optimizer inventory link are in pilot now.
              </p>
            </div>
            <div className="of-card of-card-quiet">
              <Boxes className="of-icon" />
              <h3>Already on Dock Optimizer?</h3>
              <p>
                If your organisation runs inventory in Dock Optimizer, a fridge is one more location. Items,
                prices and staff come from the account you already have.
              </p>
            </div>
          </div>
        </section>

        <section className="of-section of-alt" aria-labelledby="mods">
          <div className="of-wrap">
            <h2 id="mods">Add what your site needs</h2>
            <p className="of-sub">The iPad on its own is enough to start. These are optional, and you can add them later.</p>
            <div className="of-grid-3">
              <article className="of-card">
                <IdCard className="of-icon" />
                <h3>Pass reader</h3>
                <p>A USB reader for the staff passes you already use. Works with staff-pass fridges.</p>
              </article>
              <article className="of-card">
                <Lock className="of-icon" />
                <h3>Smart lock <span className="of-tag of-tag-muted">Coming</span></h3>
                <p>Keep the door shut until someone has paid or tapped a pass, and lock it again after.</p>
              </article>
              <article className="of-card">
                <Camera className="of-icon" />
                <h3>Camera <span className="of-tag of-tag-muted">Optional</span></h3>
                <p>A greeting when someone walks up, for fun spaces. Workplace setups usually leave it off.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="of-section" id="pricing" aria-labelledby="price-h">
          <div className="of-wrap">
            <h2 id="price-h">Pricing: pick one</h2>
            <p className="of-sub">All prices in US dollars, billed monthly in arrears. Inventory is included in each.</p>
            <div className="of-grid-3 of-prices">
              <article className="of-card of-price">
                <h3>Pay as you sell</h3>
                <p className="of-amount">5%<span> of each card sale</span></p>
                <p>Plus Stripe&apos;s standard card processing fee. Suits fridges that take card payments.</p>
              </article>
              <article className="of-card of-price of-price-lead">
                <span className="of-tag">Most teams</span>
                <h3>Per user</h3>
                <p className="of-amount">$1<span> per user a month</span></p>
                <p>Counted as everyone set up to date. Suits staff-pass pantries with a steady team.</p>
              </article>
              <article className="of-card of-price">
                <h3>Per transaction</h3>
                <p className="of-amount">$0.25<span> per tap session</span></p>
                <p>One tap, however many items are taken. Suits sites where many people visit now and then.</p>
              </article>
            </div>
            <div className="of-addons">
              <h3>For larger operators</h3>
              <div className="of-grid-2">
                <div>
                  <p className="of-addon-name">Enterprise support <span>$800 a month</span></p>
                  <p>More regular updates, further customisation, finer data access controls, and a named security and data-protection contact.</p>
                </div>
                <div>
                  <p className="of-addon-name">Integration Hub <span>$1,000 a month</span></p>
                  <p>Connections to your other systems, such as a staff directory or HR system, finance or payroll, or purchasing. Scoped with you first.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="of-section of-final">
          <div className="of-wrap of-final-inner">
            <BadgeCheck className="of-icon" />
            <h2>Set up your first fridge</h2>
            <p>You need a fridge, an iPad and a list of what goes in it.</p>
            <div className="of-cta-row of-center">
              <Link href="/signup" className="of-btn">Get started <ArrowRight size={18} /></Link>
              <a href={DEMO_KIOSK} className="of-btn of-btn-ghost">Try the demo kiosk</a>
            </div>
          </div>
        </section>
      </main>

      <footer className="of-footer">
        <div className="of-wrap of-footer-row">
          <p>
            Open Fridge is built by <a href="https://conmitto.io">Conmitto Inc.</a>, the company behind{" "}
            <a href="https://dockoptimizer.com">Dock Optimizer</a>.
          </p>
          <p>Conmitto Inc. · 21701 Stevens Creek Blvd #44, Cupertino CA 95014</p>
        </div>
      </footer>
    </div>
  );
}

function KioskMock() {
  const items = [
    { name: "Sparkling water", price: "$1.50", left: 12 },
    { name: "Greek yoghurt", price: "$2.25", left: 6 },
    { name: "Trail mix", price: "$2.00", left: 9 },
    { name: "Cold brew", price: "$3.00", left: 4 },
  ];
  return (
    <figure className="of-mock" aria-label="Example kiosk screen">
      <div className="of-mock-screen">
        <div className="of-mock-top">
          <span>Level 3 pantry</span>
          <span className="of-mock-hi">Hi, Sam</span>
        </div>
        <div className="of-mock-grid">
          {items.map((it) => (
            <div key={it.name} className="of-mock-item">
              <span className="of-mock-name">{it.name}</span>
              <span className="of-mock-price">{it.price}</span>
              <span className="of-mock-left">{it.left} left</span>
            </div>
          ))}
        </div>
        <div className="of-mock-bar">
          <span>2 items · $3.75</span>
          <span className="of-mock-done">Done</span>
        </div>
      </div>
      <figcaption className="of-mock-caption">Example screen, made-up items</figcaption>
    </figure>
  );
}
