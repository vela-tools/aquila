import { randomUUID } from "node:crypto";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const brokers = sqliteTable("brokers", {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    url: text("url").notNull(),
    contextUrl: text("context_url"),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
        .notNull()
        .$defaultFn(() => new Date()),
});

export const subscriptions = sqliteTable(
    "subscriptions",
    {
        brokerId: text("broker_id").notNull(),
        subscriptionId: text("subscription_id").notNull(),
        relayId: text("relay_id").notNull().unique(),
        endpoint: text("endpoint", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
        name: text("name"),
        q: text("q"),
        watchedAttributes: text("watched_attributes", { mode: "json" }).$type<string[]>(),
        createdAt: integer("created_at", { mode: "timestamp_ms" })
            .notNull()
            .$defaultFn(() => new Date()),
        updatedAt: integer("updated_at", { mode: "timestamp_ms" })
            .notNull()
            .$defaultFn(() => new Date()),
    },
    (table) => [primaryKey({ columns: [table.brokerId, table.subscriptionId] })],
);

export const notifications = sqliteTable(
    "notifications",
    {
        id: text("id")
            .primaryKey()
            .$defaultFn(() => randomUUID()),
        brokerId: text("broker_id").notNull(),
        subscriptionId: text("subscription_id").notNull(),
        receivedAt: integer("received_at", { mode: "timestamp_ms" })
            .notNull()
            .$defaultFn(() => new Date()),
        notifiedAt: integer("notified_at", { mode: "timestamp_ms" }),
        status: text("status", { enum: ["delivered", "failed"] }).notNull(),
        responseStatus: integer("response_status"),
        error: text("error"),
        payload: text("payload", { mode: "json" }).$type<unknown>(),
    },
    (table) => [index("notifications_subscription_idx").on(table.brokerId, table.subscriptionId, table.receivedAt)],
);
