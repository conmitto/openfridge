// The public demo kiosk linked from the home page. It is the one kiosk visitors are
// meant to try, so it is the one kiosk analytics may follow.
export const DEMO_MACHINE_ID = "a1b2c3d4-0001-4000-8000-000000000001";
export const DEMO_KIOSK_PATH = `/kiosk/${DEMO_MACHINE_ID}`;
export const CONTACT_HREF = "mailto:support@conmitto.io?subject=Open%20Fridge";

export const isDemoKiosk = (path: string | undefined) =>
    !!path && path.startsWith(DEMO_KIOSK_PATH);

// Every other kiosk screen is a real fridge with real staff at it: never recorded.
export const isPrivateKiosk = (path: string | undefined) =>
    !!path && path.startsWith("/kiosk") && !isDemoKiosk(path);
