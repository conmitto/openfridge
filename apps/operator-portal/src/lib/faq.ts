// Questions people ask before setting up a fridge. The home page shows them and the
// same list feeds its FAQPage structured data, so the two can never disagree.
// Every answer restates something the home page already says; add no new claims here.
export const FAQ: { q: string; a: string }[] = [
    {
        q: "What do I need to start?",
        a: "A fridge you already own, any recent iPad on a mount or a stand, and a list of what goes in the fridge. The iPad pairs to your account with a short code. A USB pass reader is optional, for staff-pass fridges.",
    },
    {
        q: "Can staff take items with their work pass instead of paying?",
        a: "Yes. In staff-pass mode, which is in pilot, staff tap their work pass and take what they need. Nobody pays at the fridge. At the end of the month you get one statement, by person, priced in your own currency.",
    },
    {
        q: "How much does Open Fridge cost?",
        a: "Pick one of three prices, all in US dollars and billed monthly in arrears: 5% of each card sale plus Stripe's standard card processing fee, $1 per user a month counted as everyone set up to date, or $0.25 per tap session. Inventory is included in each.",
    },
    {
        q: "How are card payments handled?",
        a: "Card payments run on Stripe. People pick items on the iPad and pay by card, and stock comes off the count once each payment clears.",
    },
    {
        q: "How do I load products and staff?",
        a: "Add items one by one, or load the whole list from a spreadsheet: CSV, Excel, or a file downloaded from Google Sheets. Staff lists load the same way.",
    },
    {
        q: "Does the camera record people?",
        a: "The camera is optional, and workplace setups usually leave it off. When it is on, the iPad itself checks whether someone has walked up so it can greet them. The picture is not sent or saved.",
    },
    {
        q: "Does it work with Dock Optimizer?",
        a: "Yes. Open Fridge is built by Conmitto Inc., the company behind Dock Optimizer, and every account includes a basic Dock Optimizer inventory manager. If your organisation already runs inventory in Dock Optimizer, a fridge is one more location. The Dock Optimizer link is in pilot.",
    },
    {
        q: "Can I try it before setting anything up?",
        a: "Yes. The live demo on this page is the real kiosk. Payments there run on Stripe's test mode, so nothing is charged.",
    },
];
