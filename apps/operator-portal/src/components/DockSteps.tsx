// What an operator does in Dock Optimizer to get a fridge ready, for someone who starts from Open
// Fridge. Each step links to the page that does it. Kiosks are free there; nothing here is a plan.
export default function DockSteps({ doBase, nonprofit, hasAccount }: { doBase: string; nonprofit: boolean; hasAccount: boolean }) {
    const link = (path: string, text: string) => <a href={doBase + path} target="_blank" rel="noreferrer">{text}</a>;
    return (
        <div className="glass-card" style={{ padding: 20, display: "grid", gap: 8 }} data-testid="dock-steps">
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Get a code from Dock Optimizer</h2>
            <p style={{ margin: 0, color: "var(--text-secondary)" }}>
                Your items, {nonprofit ? "values" : "prices"} and stock are kept in Dock Optimizer. Kiosks are free there.
            </p>
            <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 6 }}>
                {!hasAccount && <li>{link(nonprofit ? "/signup?for=nonprofit" : "/signup", "Create a Dock Optimizer account")} and confirm your email.</li>}
                <li>In Inventory, open {link("/Inventory/Kiosks", "Kiosks")} and turn kiosks on.</li>
                <li>{link("/FacilityMaster/StorageSite", "Add a storage site")} with a line for each fridge.</li>
                <li>Add the items in each fridge{nonprofit ? ", with a value if you want one" : " and their prices"}, on the fridge&apos;s Prices page in Kiosks.</li>
                <li>In {link("/Inventory/Kiosks", "Kiosks")}, choose Pair a kiosk for the fridge and type the code below.</li>
            </ol>
        </div>
    );
}
