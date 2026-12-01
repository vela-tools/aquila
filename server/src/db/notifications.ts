import type { Db } from "../db.ts";
import { notifications } from "./schema.ts";

export type StoredNotification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;

export async function addNotification(db: Db, notification: NewNotification) {
    await db.insert(notifications).values(notification);
}
