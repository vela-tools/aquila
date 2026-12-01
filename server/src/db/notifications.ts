import { and, desc, eq, lt } from "drizzle-orm";
import type { Db } from "../db.ts";
import { notifications } from "./schema.ts";

export type StoredNotification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;

export async function addNotification(db: Db, notification: NewNotification) {
    await db.insert(notifications).values(notification);
}

export async function listNotifications(
    db: Db,
    query: { brokerId: string; subscriptionId?: string; limit: number },
): Promise<StoredNotification[]> {
    const ofBroker = eq(notifications.brokerId, query.brokerId);
    return db
        .select()
        .from(notifications)
        .where(query.subscriptionId ? and(ofBroker, eq(notifications.subscriptionId, query.subscriptionId)) : ofBroker)
        .orderBy(desc(notifications.receivedAt))
        .limit(query.limit);
}

export async function purgeNotifications(db: Db, before: Date) {
    const removed = await db
        .delete(notifications)
        .where(lt(notifications.receivedAt, before))
        .returning({ id: notifications.id });
    return removed.length;
}
