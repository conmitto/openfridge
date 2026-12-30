"use client";

import { useCallback, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import KioskClient, { type CheckoutStep } from "./KioskClient";
import type { Machine, Inventory } from "@/lib/supabase/types";
import { CONTACT_HREF } from "@/lib/demo";
import { track } from "@/lib/track";

// Test card numbers only work while the kiosk runs on Stripe test keys.
const TEST_PAYMENTS = (process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "").startsWith("pk_test_");

// The public demo kiosk: the real kiosk, plus a light invitation to set up your own.
// Embedded on the home page it drops the bar (the page around it has the buttons)
// and opens links in the top window.
export default function DemoShell({
    machine,
    inventory,
    embedded,
}: {
    machine: Machine;
    inventory: Inventory[];
    embedded: boolean;
}) {
    const [step, setStep] = useState<CheckoutStep>("idle");
    const [barOpen, setBarOpen] = useState(!embedded);
    const [doneOpen, setDoneOpen] = useState(false);
    const target = embedded ? "_top" : undefined;

    const onStepChange = useCallback((s: CheckoutStep) => {
        setStep(s);
        if (s !== "idle") track("demo_step", { step: s, embedded });
        if (s === "receipt") setDoneOpen(true);
    }, [embedded]);

    return (
        <>
            <KioskClient machine={machine} inventory={inventory} onStepChange={onStepChange} />

            {barOpen && (
                <div className="ofd-bar" role="region" aria-label="About this demo">
                    <span className="ofd-dot" aria-hidden="true" />
                    <span className="ofd-text">You&apos;re trying the Open Fridge demo.</span>
                    <a href="/signup" data-track="demo_cta_signup" className="ofd-btn">
                        Set up your fridge <ArrowRight size={15} />
                    </a>
                    <a href={CONTACT_HREF} data-track="demo_cta_contact" className="ofd-link">Talk to us</a>
                    <button className="ofd-x" aria-label="Hide" onClick={() => setBarOpen(false)}><X size={16} /></button>
                </div>
            )}

            {TEST_PAYMENTS && step === "payment" && (
                <div className="ofd-hint" role="note">
                    Demo payments use Stripe test mode. Card 4242 4242 4242 4242, any future date, any CVC. Nothing is charged.
                </div>
            )}

            {doneOpen && (
                <div className="ofd-modal-wrap" role="dialog" aria-modal="true" aria-labelledby="ofd-done">
                    <div className="ofd-modal">
                        <h2 id="ofd-done">That&apos;s the whole flow.</h2>
                        <p>
                            Your customers or staff see exactly this on your own iPad, with your products and prices.
                            Stock and the monthly statement update behind it.
                        </p>
                        <div className="ofd-actions">
                            <a href="/signup" target={target} data-track="demo_done_signup" className="ofd-btn ofd-btn-lg">
                                Set up your fridge <ArrowRight size={16} />
                            </a>
                            <a href={CONTACT_HREF} target={target} data-track="demo_done_contact" className="ofd-link">Talk to us</a>
                        </div>
                        <button className="ofd-keep" data-track="demo_done_keep" onClick={() => setDoneOpen(false)}>
                            Keep exploring
                        </button>
                    </div>
                </div>
            )}

            <style>{`
                .ofd-bar { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); z-index: 60;
                    display: flex; align-items: center; gap: 12px; padding: 8px 8px 8px 16px; border-radius: 999px;
                    background: rgba(255,255,255,0.96); color: #0f172a; font: 500 14px/1.2 Inter, system-ui, sans-serif;
                    box-shadow: 0 10px 30px rgba(0,0,0,0.35); max-width: calc(100vw - 24px); }
                .ofd-dot { width: 8px; height: 8px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 0 4px rgba(34,197,94,0.18); flex-shrink: 0; }
                .ofd-text { white-space: nowrap; }
                .ofd-btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 999px;
                    background: #2563eb; color: #fff; font-weight: 600; text-decoration: none; white-space: nowrap; }
                .ofd-btn:hover { background: #1d4ed8; }
                .ofd-btn-lg { padding: 12px 20px; font-size: 16px; border-radius: 10px; }
                .ofd-link { color: #2563eb; font-weight: 600; text-decoration: none; white-space: nowrap; }
                .ofd-x { border: 0; background: transparent; color: #64748b; padding: 6px; cursor: pointer; border-radius: 50%; display: inline-flex; }
                .ofd-x:hover { background: #f1f5f9; }
                .ofd-hint { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%); z-index: 60;
                    background: #fef9c3; color: #713f12; padding: 10px 16px; border-radius: 10px; font: 500 14px/1.4 Inter, system-ui, sans-serif;
                    box-shadow: 0 8px 24px rgba(0,0,0,0.3); max-width: min(560px, calc(100vw - 24px)); text-align: center; }
                .ofd-modal-wrap { position: fixed; inset: 0; z-index: 70; background: rgba(2,6,23,0.6); display: flex; align-items: center; justify-content: center; padding: 20px; }
                .ofd-modal { background: #fff; color: #334155; border-radius: 18px; padding: 32px; max-width: 460px; width: 100%;
                    font: 400 16px/1.6 Inter, system-ui, sans-serif; box-shadow: 0 30px 80px rgba(0,0,0,0.45); text-align: left; }
                .ofd-modal h2 { color: #0f172a; font-size: 24px; font-weight: 800; letter-spacing: -0.02em; margin-bottom: 10px; }
                .ofd-actions { display: flex; align-items: center; gap: 18px; margin-top: 22px; flex-wrap: wrap; }
                .ofd-keep { margin-top: 18px; border: 0; background: none; color: #64748b; font-size: 14px; cursor: pointer; padding: 0; }
                .ofd-keep:hover { color: #0f172a; }
                @media (max-width: 640px) { .ofd-text { display: none; } }
            `}</style>
        </>
    );
}
