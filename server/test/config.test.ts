import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.ts";
import { join, resolve } from "node:path";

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

    it("serves no frontend by default", () => {
        expect(loadConfig({}).staticDir).toBeUndefined();
    });

    it("takes AQUILA_STATIC_DIR as an absolute path", () => {
        expect(loadConfig({ AQUILA_STATIC_DIR: "../dist" }).staticDir).toBe(resolve("../dist"));
    });

    it("leaves the frontend's broker to the frontend by default", () => {
        expect(loadConfig({}).frontend).toEqual({ brokerName: "", brokerUrl: "" });
    });

    it("takes the frontend's broker from AQUILA_BROKER_NAME and AQUILA_BROKER_URL", () => {
        expect(
            loadConfig({ AQUILA_BROKER_NAME: " Local Scorpio ", AQUILA_BROKER_URL: "http://localhost:9091/ngsi-ld/v1" })
                .frontend,
        ).toEqual({ brokerName: "Local Scorpio", brokerUrl: "http://localhost:9091/ngsi-ld/v1" });
    });

    it("allows every broker by default", () => {
        expect(loadConfig({}).allowedBrokerUrls).toEqual([]);
    });

    it("takes the allowed brokers from AQUILA_ALLOWED_BROKER_URLS", () => {
        expect(
            loadConfig({ AQUILA_ALLOWED_BROKER_URLS: " https://a.example/ , http://localhost:9091/,," })
                .allowedBrokerUrls,
        ).toEqual(["https://a.example/", "http://localhost:9091/"]);
    });

    it("leaves the public address unset by default", () => {
        expect(loadConfig({}).publicUrl).toBeUndefined();
    });

    it("takes AQUILA_PUBLIC_URL without a trailing slash", () => {
        expect(loadConfig({ AQUILA_PUBLIC_URL: " https://aquila.example.com/tools/ " }).publicUrl).toBe(
            "https://aquila.example.com/tools",
        );
    });

    it.each(["aquila:2361", "ftp://aquila", "http://"])("rejects AQUILA_PUBLIC_URL=%s", (value) => {
        expect(() => loadConfig({ AQUILA_PUBLIC_URL: value })).toThrow("AQUILA_PUBLIC_URL");
    });
    it("allows every notification endpoint by default", () => {
        expect(loadConfig({}).allowedEndpointUrls).toEqual([]);
    });

    it("takes the allowed endpoints from AQUILA_ALLOWED_ENDPOINT_URLS", () => {
        expect(
            loadConfig({ AQUILA_ALLOWED_ENDPOINT_URLS: "https://hooks.example.com/, http://receiver:8099/" })
                .allowedEndpointUrls,
        ).toEqual(["https://hooks.example.com/", "http://receiver:8099/"]);
    });
    it("maps no broker URL by default", () => {
        expect(loadConfig({}).brokerUrlMap).toEqual([]);
    });

    it("takes AQUILA_BROKER_URL_MAP", () => {
        expect(
            loadConfig({ AQUILA_BROKER_URL_MAP: "http://localhost:9091/=http://scorpio:9090/" }).brokerUrlMap,
        ).toEqual([["http://localhost:9091/", "http://scorpio:9090/"]]);
    });

    it("keeps notifications for 30 days by default", () => {
        expect(loadConfig({}).retentionDays).toBe(30);
    });

    it("takes AQUILA_NOTIFICATION_RETENTION_DAYS, with 0 for good", () => {
        expect(loadConfig({ AQUILA_NOTIFICATION_RETENTION_DAYS: "7" }).retentionDays).toBe(7);
        expect(loadConfig({ AQUILA_NOTIFICATION_RETENTION_DAYS: "0" }).retentionDays).toBe(0);
    });

    it.each(["-1", "1.5", "week"])("rejects AQUILA_NOTIFICATION_RETENTION_DAYS=%s", (value) => {
        expect(() => loadConfig({ AQUILA_NOTIFICATION_RETENTION_DAYS: value })).toThrow(
            "AQUILA_NOTIFICATION_RETENTION_DAYS",
        );
    });
    it("leaves email off by default, in UTC", () => {
        expect(loadConfig({}).email).toBeUndefined();
        expect(loadConfig({}).timeZone).toBe("UTC");
    });

    it("takes the email settings AquilaNotification used", () => {
        expect(
            loadConfig({ SCW_SECRET_KEY: "secret", SCW_PROJECT_ID: "project", MAIL_FROM: "alerts@example.com" }).email,
        ).toEqual({ secretKey: "secret", projectId: "project", region: "fr-par", from: "alerts@example.com" });
    });

    it("reads the Scaleway key from a file", () => {
        const dir = mkdtempSync(join(tmpdir(), "aquila-config-"));
        const file = join(dir, "scw");
        writeFileSync(file, "from-file\n");
        const email = loadConfig({ SCW_SECRET_KEY_FILE: file, SCW_PROJECT_ID: "p", MAIL_FROM: "a@example.com" }).email;
        expect(email?.secretKey).toBe("from-file");
        rmSync(dir, { recursive: true, force: true });
    });

    it("refuses part of the email settings", () => {
        expect(() => loadConfig({ SCW_SECRET_KEY: "secret" })).toThrow("MAIL_FROM");
    });

    it("takes AQUILA_TIME_ZONE, and refuses one that does not exist", () => {
        expect(loadConfig({ AQUILA_TIME_ZONE: "Europe/Ljubljana" }).timeZone).toBe("Europe/Ljubljana");
        expect(() => loadConfig({ AQUILA_TIME_ZONE: "Mars/Olympus" })).toThrow("AQUILA_TIME_ZONE");
    });
    it("leaves SMS off by default, and takes the key AquilaNotification used", () => {
        expect(loadConfig({}).sms).toBeUndefined();
        expect(loadConfig({ GWA_API_KEY: "key" }).sms).toEqual({ apiKey: "key" });
    });
});
