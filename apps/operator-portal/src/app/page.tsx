import type { Metadata } from "next";
import Link from "next/link";
import "./home.css";
import HeroStory from "@/components/HeroStory";
import LiveDemo from "@/components/LiveDemo";
import { CONTACT_HREF, DEMO_KIOSK_PATH } from "@/lib/demo";
import { FAQ } from "@/lib/faq";
import { homeJsonLd } from "@/lib/jsonld";
import { SiteFooter } from "@/components/LegalPage";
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
  openGraph: {
    type: "website",
    url: "https://www.open-fridge.com/",
    siteName: "Open Fridge",
    title: "Open Fridge: a self-serve shop or staff pantry on a fridge you own",
    description: "An iPad on your own fridge. People tap, take what they want, and pay by card or put it on a monthly statement.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Open Fridge: a self-serve shop or staff pantry on a fridge you own",
    description: "An iPad on your own fridge. People tap, take what they want, and pay by card or put it on a monthly statement.",
  },
  // Search Console ownership check for https://www.open-fridge.com/ (a public token).
  verification: { google: "mJd2HZwOSfPLoNbic0G5lgWix0Kt_C9oXmJWbKbOK8Q" },
};

// Plain <a> links (a full page load) into the demo kiosk, so it starts fresh.
const DEMO_KIOSK = DEMO_KIOSK_PATH;

export default function LandingPage() {
  return (
    <div className="of-page">
      <script
        type="application/ld+json"
        // Static data built from constants in this repo, never from user input.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeJsonLd()).replace(/</g, "\\u003c") }}
      />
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
            <a href="#faq" className="of-hide-sm">FAQ</a>
            <Link href="/login">Sign in</Link>
            <Link href="/signup" className="of-btn of-btn-sm" data-track="nav_signup">Get started</Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="of-hero">
          <div className="of-hero-bg" aria-hidden="true"><span /><span /><span /></div>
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
                <Link href="/signup" className="of-btn" data-track="hero_signup">Get started <ArrowRight size={18} /></Link>
                <a href="#demo" className="of-btn of-btn-ghost" data-track="hero_demo">Try the live demo</a>
              </div>
            </div>
            <HeroStory />
          </div>
        </section>

        <section className="of-section of-demo" id="demo" aria-labelledby="demo-h">
          <div className="of-wrap of-demo-grid">
            <div className="of-demo-copy">
              <p className="of-eyebrow">Live demo</p>
              <h2 id="demo-h">This is the real kiosk. Try it.</h2>
              <p>
                Tap the screen to start, add a few items and check out. Payments here run on Stripe&apos;s test
                mode, so use card 4242 4242 4242 4242 with any future date and any CVC. Nothing is charged.
              </p>
              <div className="of-cta-row">
                <Link href="/signup" className="of-btn" data-track="demo_section_signup">Set up your fridge <ArrowRight size={18} /></Link>
                <a href={CONTACT_HREF} className="of-btn of-btn-ghost" data-track="demo_section_contact">Talk to us</a>
              </div>
              <p className="of-note of-demo-full">
                <a href={DEMO_KIOSK} data-track="demo_open_full">Open the demo full screen</a>, the way it looks on an iPad.
              </p>
            </div>
            <LiveDemo />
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
              <h3>
                Already on{" "}
                <a href="https://conmitto.io/dock-optimizer" className="of-inline-link" data-track="do_card_link">Dock Optimizer</a>?
              </h3>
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
                  <p className="of-addon-name">
                    <a href="https://conmitto.io/pricing#enterprise" data-track="addon_enterprise">Enterprise support</a>{" "}
                    <span>$800 a month</span>
                  </p>
                  <p>More regular updates, further customisation, finer data access controls, and a named security and data-protection contact.</p>
                </div>
                <div>
                  <p className="of-addon-name">
                    <a href="https://conmitto.io/pricing#addon-integration" data-track="addon_integration_hub">Integration Hub</a>{" "}
                    <span>$1,000 a month</span>
                  </p>
                  <p>Connections to your other systems, such as a staff directory or HR system, finance or payroll, or purchasing. Scoped with you first.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="of-section of-alt" id="faq" aria-labelledby="faq-h">
          <div className="of-wrap">
            <h2 id="faq-h">Questions people ask</h2>
            <div className="of-grid-2 of-faq">
              {FAQ.map(({ q, a }) => (
                <article className="of-card" key={q}>
                  <h3>{q}</h3>
                  <p>{a}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="of-section of-final">
          <div className="of-wrap of-final-inner">
            <BadgeCheck className="of-icon" />
            <h2>Set up your first fridge</h2>
            <p>You need a fridge, an iPad and a list of what goes in it.</p>
            <div className="of-cta-row of-center">
              <Link href="/signup" className="of-btn" data-track="final_signup">Get started <ArrowRight size={18} /></Link>
              <a href={CONTACT_HREF} className="of-btn of-btn-ghost" data-track="final_contact">Talk to us</a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
