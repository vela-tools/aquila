import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export function openDatabase(dataDir?: string) {
    if (dataDir === undefined) return new DatabaseSync(":memory:");
    mkdirSync(dataDir, { recursive: true });
    return new DatabaseSync(join(dataDir, "aquila.db"));
}
