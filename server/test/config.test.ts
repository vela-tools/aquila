import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.ts";

describe("loadConfig", () => {
    it("listens on 2370 by default", () => {
        expect(loadConfig({}).port).toBe(2370);
    });

    it("takes PORT", () => {
        expect(loadConfig({ PORT: "8080" }).port).toBe(8080);
    });

    it.each(["abc", "0", "70000", "1.5"])("rejects PORT=%s", (value) => {
        expect(() => loadConfig({ PORT: value })).toThrow("PORT");
    });

    it("keeps the data in ./data by default", () => {
        expect(loadConfig({}).dataDir).toBe("./data");
    });

    it("takes AQUILA_DATA_DIR", () => {
        expect(loadConfig({ AQUILA_DATA_DIR: "/data" }).dataDir).toBe("/data");
    });
});
