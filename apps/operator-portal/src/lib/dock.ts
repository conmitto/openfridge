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
    const error = res.ok ? null : ((json as { error?: string } | null)?.error ?? `Inventory system answered ${res.status}`);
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
}

export interface Statement {
    month: string;
    timeZone: string;
    fromUtc: string;
    toUtc: string;
    units: number;
    amount: number;
    unpricedUnits: number;
    consumers: {
        consumerId: number;
        externalStaffId: string;
        name: string;
        costCentre: string | null;
        units: number;
        amount: number;
        unpricedUnits: number;
        lines: { atLocal: string; sku: string; name: string; quantity: number; unitPrice: number | null; amount: number | null; kind: string }[];
    }[];
}
