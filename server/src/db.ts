import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

export async function openDatabase(dataDir?: string) {
    if (dataDir === undefined) return PGlite.create();
    mkdirSync(dataDir, { recursive: true });
    return PGlite.create({ dataDir });
}
