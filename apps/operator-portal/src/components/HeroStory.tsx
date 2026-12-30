"use client";

import { useEffect, useState } from "react";
import { Check, IdCard } from "lucide-react";

// A looping, made-up example of one visit: tap a pass, pick two items, done.
// Stock and the statement update beside it, which is the part a fridge on its own can't do.
const ITEMS = [
    { name: "Sparkling water", price: 1.5, left: 12 },
    { name: "Greek yoghurt", price: 2.25, left: 6 },
    { name: "Trail mix", price: 2.0, left: 9 },
    { name: "Cold brew", price: 3.0, left: 4 },
];
const PICKS = [0, 1];
const PHASES = 5; // 0 tap, 1 shelf, 2 first pick, 3 second pick, 4 done
const STEP_MS = [2200, 1600, 1400, 1800, 3400];

export default function HeroStory() {
    const [phase, setPhase] = useState(0);

    useEffect(() => {
        // Less motion asked for: settle on the finished visit and stay there.
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (still && phase === 4) return;
        const next = still ? () => setPhase(4) : () => setPhase((p) => (p + 1) % PHASES);
        const t = setTimeout(next, still ? 0 : STEP_MS[phase]);
        return () => clearTimeout(t);
    }, [phase]);

    const picked = phase >= 3 ? PICKS : phase >= 2 ? PICKS.slice(0, 1) : [];
    const total = picked.reduce((sum, i) => sum + ITEMS[i].price, 0);
    const done = phase === 4;
    const barText = done
        ? "Added to your statement"
        : picked.length
            ? `${picked.length} item${picked.length > 1 ? "s" : ""} · $${total.toFixed(2)}`
            : "Pick what you take";

    return (
        <figure className="of-story" aria-label="Example of one visit to an Open Fridge kiosk">
            <div className="of-story-screen">
                {phase === 0 ? (
                    <div className="of-story-tap">
                        <span className="of-story-ring"><IdCard size={34} /></span>
                        <p className="of-story-big">Tap your pass to start</p>
                        <p className="of-story-small">Level 3 pantry</p>
                    </div>
                ) : (
                    <>
                        <div className="of-mock-top">
                            <span>Level 3 pantry</span>
                            <span className="of-mock-hi">Hi, Sam</span>
                        </div>
                        <div className="of-mock-grid">
                            {ITEMS.map((it, i) => {
                                const on = picked.includes(i);
                                const left = done && on ? it.left - 1 : it.left;
                                return (
                                    <div key={it.name} className={`of-mock-item${on ? " is-on" : ""}`}>
                                        <span className="of-mock-name">{it.name}</span>
                                        <span className="of-mock-price">${it.price.toFixed(2)}</span>
                                        <span className="of-mock-left">{left} left</span>
                                        {on && <span className="of-story-check"><Check size={14} /></span>}
                                    </div>
                                );
                            })}
                        </div>
                        <div className={`of-mock-bar${done ? " is-done" : ""}`}>
                            <span>{barText}</span>
                            <span className="of-mock-done">{done ? <Check size={16} /> : "Done"}</span>
                        </div>
                    </>
                )}
            </div>

            <div className={`of-float of-float-a${done ? " is-in" : ""}`} aria-hidden={!done}>
                <span className="of-float-label">Stock</span>
                <span>Sparkling water <b>11 left</b></span>
                <span>Greek yoghurt <b>5 left</b></span>
            </div>
            <div className={`of-float of-float-b${done ? " is-in" : ""}`} aria-hidden={!done}>
                <span className="of-float-label">December statement</span>
                <span>Sam · 2 items <b>$3.75</b></span>
            </div>
            <figcaption className="of-mock-caption">Example visit, made-up items</figcaption>
        </figure>
    );
}
