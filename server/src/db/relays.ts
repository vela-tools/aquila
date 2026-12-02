import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../db.ts";
import { subscriptions } from "./schema.ts";

export type Relay = typeof subscriptions.$inferSelect;
type RelayKey = Pick<Relay, "brokerId" | "subscriptionId">;
export type RelayDetails = Partial<Pick<Relay, "name" | "q" | "watchedAttributes">>;

const byKey = ({ brokerId, subscriptionId }: RelayKey) =>
    and(eq(subscriptions.brokerId, brokerId), eq(subscriptions.subscriptionId, subscriptionId));

export async function saveRelay(
    db: Db,
    relay: Pick<Relay, "brokerId" | "subscriptionId" | "relayId" | "endpoint">,
    details: RelayDetails = {},
) {
    await db
        .insert(subscriptions)
        .values({ ...relay, ...details })
        .onConflictDoUpdate({
            target: [subscriptions.brokerId, subscriptions.subscriptionId],
            set: { relayId: relay.relayId, endpoint: relay.endpoint, ...details, updatedAt: new Date() },
        });
}

export async function updateRelayDetails(db: Db, key: RelayKey, details: RelayDetails) {
    if (Object.keys(details).length === 0) return;
    await db
        .update(subscriptions)
        .set({ ...details, updatedAt: new Date() })
        .where(byKey(key));
}

export async function relayOf(db: Db, key: RelayKey): Promise<Relay | null> {
    const [row] = await db.select().from(subscriptions).where(byKey(key));
    return row ?? null;
}

export async function relayById(db: Db, relayId: string): Promise<Relay | null> {
    const [row] = await db.select().from(subscriptions).where(eq(subscriptions.relayId, relayId));
    return row ?? null;
}

export async function relaysById(db: Db, relayIds: readonly string[]): Promise<Map<string, Relay>> {
    if (relayIds.length === 0) return new Map();
    const rows = await db
        .select()
        .from(subscriptions)
        .where(inArray(subscriptions.relayId, [...relayIds]));
    return new Map(rows.map((row) => [row.relayId, row]));
}

export async function removeRelay(db: Db, key: RelayKey) {
    await db.delete(subscriptions).where(byKey(key));
}
