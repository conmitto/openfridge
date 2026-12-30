import { ImageResponse } from "next/og";

// The share card for open-fridge.com: what shows when the link is pasted into
// Slack, LinkedIn, iMessage or email. Drawn from the home page's own colours.
export const alt = "Open Fridge: a self-serve shop or staff pantry on a fridge you own";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const items = [
    { name: "Sparkling water", price: "$1.50", on: true },
    { name: "Greek yoghurt", price: "$2.25", on: false },
    { name: "Cold brew", price: "$3.00", on: true },
];

// Inter, the home page's font, fetched once at build time. If Google Fonts can't be
// reached the card still renders in the default sans-serif.
async function inter(weight: number): Promise<ArrayBuffer | null> {
    try {
        const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Inter:wght@${weight}`)).text();
        const url = css.match(/src: url\(([^)]+)\) format\('(?:truetype|opentype)'\)/)?.[1];
        return url ? await (await fetch(url)).arrayBuffer() : null;
    } catch {
        return null;
    }
}

export default async function OpengraphImage() {
    const [regular, bold, heavy] = await Promise.all([inter(400), inter(700), inter(800)]);
    const fonts = [
        regular && { name: "Inter", data: regular, weight: 400 as const },
        bold && { name: "Inter", data: bold, weight: 700 as const },
        heavy && { name: "Inter", data: heavy, weight: 800 as const },
    ].filter((f): f is NonNullable<typeof f> => Boolean(f));
    return new ImageResponse(
        (
            <div
                style={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    background: "#ffffff",
                    position: "relative",
                    fontFamily: fonts.length ? "Inter" : "sans-serif",
                }}
            >
                <div style={{ position: "absolute", width: 620, height: 620, borderRadius: 620, background: "#dbe6ff", top: -260, right: -120, display: "flex" }} />
                <div style={{ position: "absolute", width: 420, height: 420, borderRadius: 420, background: "#ddf5ec", bottom: -240, right: 330, display: "flex" }} />
                <div style={{ position: "absolute", width: 340, height: 340, borderRadius: 340, background: "#efe9ff", top: 260, left: -190, display: "flex" }} />

                <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 0 60px 72px", width: 660 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                        <div style={{ width: 52, height: 52, borderRadius: 14, background: "linear-gradient(135deg,#3b82f6,#8b5cf6)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                            <svg width="34" height="34" viewBox="-12 -12 24 24" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none">
                                <line x1="0" y1="-9" x2="0" y2="9" />
                                <line x1="7.8" y1="-4.5" x2="-7.8" y2="4.5" />
                                <line x1="-7.8" y1="-4.5" x2="7.8" y2="4.5" />
                            </svg>
                        </div>
                        <div style={{ fontSize: 34, fontWeight: 700, color: "#0f172a" }}>Open Fridge</div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
                        <div style={{ fontSize: 62, lineHeight: 1.08, fontWeight: 800, color: "#0f172a", letterSpacing: -1.5 }}>
                            A self-serve shop or staff pantry on a fridge you own.
                        </div>
                        <div style={{ fontSize: 28, lineHeight: 1.35, color: "#475569" }}>
                            Tap, take, and pay by card or put it on the monthly statement.
                        </div>
                    </div>
                    <div style={{ fontSize: 24, color: "#2563eb", fontWeight: 600 }}>open-fridge.com</div>
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", flex: 1, paddingRight: 56 }}>
                    <div style={{ width: 400, display: "flex", flexDirection: "column", background: "#0f172a", borderRadius: 34, padding: 18, boxShadow: "0 30px 60px rgba(15,23,42,0.25)" }}>
                        <div style={{ display: "flex", flexDirection: "column", background: "#111c33", borderRadius: 22, padding: "22px 20px", gap: 12 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", color: "#e2e8f0", fontSize: 20, fontWeight: 700 }}>
                                <span>Office fridge</span>
                                <span style={{ color: "#4ade80", fontSize: 16 }}>Hi, Sam</span>
                            </div>
                            {items.map((it) => (
                                <div
                                    key={it.name}
                                    style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        padding: "14px 16px",
                                        borderRadius: 14,
                                        background: it.on ? "#1e3a8a" : "#1a2540",
                                        border: it.on ? "2px solid #3b82f6" : "2px solid #1a2540",
                                        color: "#f1f5f9",
                                        fontSize: 20,
                                    }}
                                >
                                    <span>{it.name}</span>
                                    <span style={{ color: "#5eead4", fontWeight: 700 }}>{it.price}</span>
                                </div>
                            ))}
                            <div style={{ display: "flex", justifyContent: "center", marginTop: 4, padding: "14px 0", borderRadius: 14, background: "#2563eb", color: "white", fontSize: 20, fontWeight: 700 }}>
                                Take 2 items · $4.50
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        ),
        { ...size, fonts },
    );
}
