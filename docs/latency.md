# Kiosk latency: what a tap costs from Singapore

Measured 2026-12-27 on a development machine, against Dock Optimizer staging. The kiosk ran locally
(`next dev`) with its own database in Docker; every Dock Optimizer call went to staging for real.

## The distance

Microsoft's measured median round trip between its Southeast Asia (Singapore) and Central US regions
is **197 ms** ([Azure network latency](https://learn.microsoft.com/en-us/azure/networking/azure-network-latency),
30 days to 2026-07-30). An office on the public internet will see at least that.

## How it is simulated

- **The iPad far away, the app next to Dock Optimizer:** Chrome's network emulation on the iPad
  browser, 197 ms. Chrome treats this as a floor per request, not an addition, so it understates:
  a step that already took 100 ms gains about 100 ms, not 197.
- **The app far away from Dock Optimizer:** `DOCK_SIMULATED_LATENCY_MS=197` in the app's
  environment. It adds exactly that before every Dock Optimizer call. It is ignored in production
  builds (`simulatedLatencyMs` in `src/lib/dock.ts`).

The walk is a script driving an iPad-sized browser: tap a pass, take one item, Done, then
"That's wrong, undo it". One warm-up visit, then the median of 5 to 7 visits. Each step waits for
the screen's text to change, checked every frame. An earlier version waited with Playwright's
default checks, which back off to every 500 ms and made the far-app numbers look twice as slow.

## Results (median ms)

Every Dock Optimizer call here also crossed this machine's real 44 ms round trip to staging.

| Layout | Tap → shelf | Done → receipt | Undo → done | Kiosk page load |
| --- | --- | --- | --- | --- |
| Nothing added | 129 | 180 | 181 | 289 |
| iPad +197 ms (app next to Dock Optimizer) | 238 | 249 | 248 | 1,034 |
| Dock Optimizer +197 ms (app in Singapore) | 345 | 403 | 376 | 469 |

## What it means

- Each step (tap, Done, undo) is one request from the iPad and one call to Dock Optimizer, so it
  crosses the ocean once whichever side the app sits on. Allowing for Chrome's floor, both layouts
  come to roughly 0.35 to 0.4 s a step.
- A full page load makes many requests, so it is much slower with the iPad far from the app. The
  kiosk loads the page in full only when it starts; between visits it refreshes with one request.
- First-time enrolment makes three Dock Optimizer calls, so it favours the app next to Dock Optimizer.
- The bigger risk is Dock Optimizer itself: during one run, staging took up to 1.3 s on a take, and
  a cold catalog call has taken 0.7 s (and once over 8 s, on 2026-12-23).
- Not measured: a real iPad on a Singapore network. A probe service with Singapore nodes could
  measure that against a public URL; it has not been used.
