# Smart lock: what an adapter needs

The Smart lock switch in Setup calls `openLock()` in `src/lib/lock.ts`:

- After a known pass is tapped, so the person can open the door and choose.
- After a card payment is recorded.

Today it is a stub that logs and opens nothing. A failed or missing lock never blocks a take.

## When to open

- **Staff passes:** on the tap, because the person chooses after opening the door. What they record
  on the screen is trusted, as it is today.
- **Card:** after payment, because the basket is chosen on the screen before paying.

A lock that reports when the door closes would let the kiosk end the session at that moment rather
than on a timer. None of the code depends on that yet.

## What an adapter needs

1. **Per-kiosk settings** in Open Fridge's database, on `Kiosk`:
   - lock type
   - device id
   - an encrypted credential, kept like `doKeyCipher`
   - how long to stay open

   These belong per fridge, not per org.
2. **One function per lock type:** `open(kiosk, seconds) → { opened, reason }`. It has a short
   timeout, and a failure is logged, never thrown at the take.
3. **Where the call comes from.** Most cloud-connected locks (Nuki, SwitchBot, Igloohome, and many
   Wi-Fi relays) take an HTTPS call from the server. A Bluetooth-only lock has to be opened by the
   iPad instead. That needs a native shell, so check before buying hardware for that.
4. **A record of each opening:** kiosk, session and time. It can go on `TapSession`, so an operator
   can match a door event to a take.
5. **A test mode:** an adapter that "opens" a webhook URL, so the whole flow can be walked without
   hardware.

The old app called one configured REST URL with a bearer key, which covers the Wi-Fi relay case.
That is a reasonable first adapter.
