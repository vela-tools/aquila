import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "../src/db.ts";

describe("openDatabase", () => {
    let dir: string | undefined;

    afterEach(() => {
        if (dir) rmSync(dir, { recursive: true, force: true });
        dir = undefined;
    });

    it("keeps the data in aquila.db across restarts", () => {
        dir = mkdtempSync(join(tmpdir(), "aquila-db-"));
        const dataDir = join(dir, "data");

        const first = openDatabase(dataDir);
        first.exec("create table t (id integer)");
        first.exec("insert into t values (1)");
        first.close();

        expect(existsSync(join(dataDir, "aquila.db"))).toBe(true);

        const second = openDatabase(dataDir);
        expect(second.prepare("select count(*) as n from t").get()).toEqual({ n: 1 });
        second.close();
    });
});
