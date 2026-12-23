"use client";

import { useActionState } from "react";
import { makePairingCode, type PairingState } from "./actions";

export default function PairButton({ kioskId }: { kioskId: string }) {
    const [state, action, pending] = useActionState<PairingState, FormData>(makePairingCode, { code: null, kioskId: null });
    return (
        <form action={action} style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <input type="hidden" name="kioskId" value={kioskId} />
            <button className="btn-primary" disabled={pending} style={{ minHeight: 40 }}>Make a pairing code</button>
            {state.code && (
                <span role="status">
                    On the iPad, open <code>/kiosk</code> and enter{" "}
                    <strong data-testid="pairing-code" style={{ fontSize: 22, letterSpacing: "0.15em" }}>{state.code}</strong>{" "}
                    within 10 minutes.
                </span>
            )}
        </form>
    );
}
