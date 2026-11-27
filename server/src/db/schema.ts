import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const brokers = sqliteTable("brokers", {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    url: text("url").notNull(),
    contextUrl: text("context_url"),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
        .notNull()
        .$defaultFn(() => new Date()),
});
