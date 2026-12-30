"use client";

import { useEffect, useRef, useState } from "react";
import { DEMO_KIOSK_PATH } from "@/lib/demo";

// The real demo kiosk inside an iPad-shaped frame. It renders at kiosk size and is
// scaled down to fit, so it looks and behaves exactly as it does on a fridge.
const KIOSK_W = 1180;
const KIOSK_H = 820;

export default function LiveDemo() {
    const boxRef = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(0.5);
    const [show, setShow] = useState(false);

    useEffect(() => {
        const box = boxRef.current;
        if (!box) return;
        const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / KIOSK_W));
        ro.observe(box);
        // Load the kiosk only when the section is close to view.
        const io = new IntersectionObserver(
            ([e]) => {
                if (e.isIntersecting) {
                    setShow(true);
                    io.disconnect();
                }
            },
            { rootMargin: "400px" },
        );
        io.observe(box);
        return () => {
            ro.disconnect();
            io.disconnect();
        };
    }, []);

    return (
        <div className="of-ipad">
            <div ref={boxRef} className="of-ipad-screen" style={{ height: KIOSK_H * scale }}>
                {show && (
                    <iframe
                        title="Open Fridge demo kiosk"
                        src={`${DEMO_KIOSK_PATH}?embed=1`}
                        width={KIOSK_W}
                        height={KIOSK_H}
                        style={{ transform: `scale(${scale})` }}
                    />
                )}
            </div>
        </div>
    );
}
