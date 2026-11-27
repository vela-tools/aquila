import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "../src/db.ts";
import { brokers } from "../src/db/schema.ts";

describe("openDatabase", () => {
    let dir: string | undefined;

    afterEach(() => {
        if (dir) rmSync(dir, { recursive: true, force: true });
        dir = undefined;
    });

    it("creates the tables", async () => {
        const db = openDatabase();
        expect(await db.select().from(brokers)).toEqual([]);
        db.$client.close();
    });

    it("keeps the data in aquila.db across restarts", async () => {
        dir = mkdtempSync(join(tmpdir(), "aquila-db-"));
        const dataDir = join(dir, "data");

        const first = openDatabase(dataDir);
        await first.insert(brokers).values({ id: "local", name: "Local", url: "http://localhost:9090/ngsi-ld/v1" });
        first.$client.close();

        expect(existsSync(join(dataDir, "aquila.db"))).toBe(true);

        const second = openDatabase(dataDir);
        expect(await second.select({ id: brokers.id }).from(brokers)).toEqual([{ id: "local" }]);
        second.$client.close();
    });
});
