import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-sqlite";
import { migrate } from "drizzle-orm/node-sqlite/migrator";

export const MIGRATIONS = fileURLToPath(new URL("../drizzle", import.meta.url));

export function openDatabase(dataDir?: string) {
    let path = ":memory:";
    if (dataDir !== undefined) {
        mkdirSync(dataDir, { recursive: true });
        path = join(dataDir, "aquila.db");
    }
    const db = drizzle({ client: new DatabaseSync(path) });
    migrate(db, { migrationsFolder: MIGRATIONS });
    return db;
}

export type Db = ReturnType<typeof openDatabase>;
