import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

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
        createdAt: integer("created_at", { mode: "timestamp_ms" })
            .notNull()
            .$defaultFn(() => new Date()),
        updatedAt: integer("updated_at", { mode: "timestamp_ms" })
            .notNull()
            .$defaultFn(() => new Date()),
    },
    (table) => [primaryKey({ columns: [table.brokerId, table.subscriptionId] })],
);
