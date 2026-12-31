import "server-only";
import { requireEnv } from "./env";

// The only door between Open Fridge and Dock Optimizer. Every call uses a
// confined key: a kiosk key (its own location's catalog, badge lookup, takes)
// or a staff-list key (people, badge links, the statement). The base URL is
// fixed by the deployment, never by an operator, so a key cannot be sent to
// another host.

export interface DockResult<T> {
    status: number;
    data: T | null;
    error: string | null;
    replayed: boolean;
}

const TIMEOUT_MS = 8000;

/**
 * Development only: wait this long before each call, to feel the kiosk as it would be with Dock
 * Optimizer far away (Singapore to Central US is about 197 ms a round trip; see docs/latency.md).
 * Ignored in production builds, so a stray setting can never slow a real kiosk.
 */
export function simulatedLatencyMs(env: Record<string, string | undefined> = process.env): number {
    if (env.NODE_ENV === "production") return 0;
    const ms = Number(env.DOCK_SIMULATED_LATENCY_MS);
    return Number.isFinite(ms) && ms > 0 ? Math.min(ms, 5000) : 0;
}

/** Dock Optimizer answered 401: the key was revoked or mistyped. It will not come back by itself. */
export const KEY_REFUSED = "Dock Optimizer no longer accepts this key. It may have been revoked.";

export async function dockCall<T>(
    key: string,
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    body?: unknown,
    headers: Record<string, string> = {}
): Promise<DockResult<T>> {
    if (!path.startsWith("/api/v1/kiosk/") && !path.startsWith("/api/v1/consumers")) {
        throw new Error("Open Fridge calls only the kiosk and consumers routes");
    }
    const base = requireEnv("DOCK_OPTIMIZER_BASE_URL").replace(/\/+$/, "");
    const delay = simulatedLatencyMs();
    if (delay) await new Promise((r) => setTimeout(r, delay));
    let res: Response;
    try {
        res = await fetch(base + path, {
            method,
            redirect: "error",
            cache: "no-store",
            signal: AbortSignal.timeout(TIMEOUT_MS),
            headers: {
                Authorization: `Bearer ${key}`,
                Accept: "application/json",
                ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
                ...headers,
            },
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
    } catch {
        return { status: 0, data: null, error: "Can't reach the inventory system. Try again.", replayed: false };
    }
    const text = await res.text();
    let json: unknown = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
    const error = res.ok ? null
        : res.status === 401 ? KEY_REFUSED
        : ((json as { error?: string } | null)?.error ?? `Inventory system answered ${res.status}`);
    return {
        status: res.status,
        data: res.ok ? (json as T) : null,
        error,
        replayed: res.headers.get("Idempotent-Replayed") === "true",
    };
}

// ── Shapes Dock Optimizer returns (see its /api/v1 kiosk and consumers routes)

export interface CatalogItem {
    sku: string;
    name: string;
    category: string | null;
    unitOfMeasure: string | null;
    unitPrice: number | null;
    available: number;
}

export interface Catalog {
    storageLocationId: number;
    storageLocationName: string;
    facilityId: number | null;
    items: CatalogItem[];
    /** The org's sale-price currency, set in Dock Optimizer. Absent from older versions. */
    currency?: string | null;
}

export interface Person {
    consumerId: number;
    name: string;
}

export interface ConsumerRow {
    id: number;
    externalStaffId: string;
    name: string;
    costCentre: string | null;
    isActive: boolean;
    hasBadge: boolean;
    badgeLinkedUtc: string | null;
}

export interface ConsumerPage {
    totalCount: number;
    limit: number;
    offset: number;
    consumers: ConsumerRow[];
}

export interface TakeResult {
    takeId: number;
    idempotencyKey: string;
    consumerId: number;
    storageLocationId: number;
    lines: { sku: string; name: string; quantity: number; unitPrice: number | null; amount: number | null }[];
    total: number;
    unpricedUnits: number;
    createdUtc: string;
    settlement?: string | null;
    identifiedBy?: string | null;
    currency?: string | null;
}

/** How the person at the kiosk was known, as Dock Optimizer records it on the take. */
export type IdentifiedBy = "badge" | "staff_id" | "id_check" | "none";

export interface ReturnResult {
    returnId: number;
    takeId: number;
    idempotencyKey: string;
    consumerId: number;
    lines: { sku: string; name: string; quantity: number; unitPrice: number | null; amount: number | null }[];
    amount: number;
    unpricedUnits: number;
    createdUtc: string;
    currency?: string | null;
}

export interface Statement {
    month: string;
    timeZone: string;
    fromUtc: string;
    toUtc: string;
    units: number;
    amount: number;
    unpricedUnits: number;
    /** The org's sale-price currency in Dock Optimizer. Absent from older versions. */
    currency?: string | null;
    consumers: {
        consumerId: number;
        externalStaffId: string;
        name: string;
        costCentre: string | null;
        units: number;
        amount: number;
        unpricedUnits: number;
        lines: StatementLine[];
    }[];
    /** Paid at a kiosk, and put on account. Absent from older versions. */
    paidAmount?: number;
    accountAmount?: number;
}

export interface StatementLine {
    atLocal: string; sku: string; name: string; quantity: number; unitPrice: number | null; amount: number | null; kind: string;
    /** Which take the line belongs to, whether it was paid or put on account, and the payment's id at the processor. */
    takeId?: number | null; settlement?: string | null; paymentReference?: string | null;
}
