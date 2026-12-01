import { QueryClient } from "@tanstack/react-query";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { useNgsiBrokers, type NgsiBroker, type NgsiBrokersValue } from "@vela-tools/ngsi";
import { createMockNgsiAdapter } from "@vela-tools/ngsi/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AquilaProviders } from "../src/AquilaProviders";

const config = { brokerName: "Configured", brokerUrl: "https://configured.example/ngsi-ld/v1" };

let fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>;
let value: NgsiBrokersValue;

function Probe() {
    const brokers = useNgsiBrokers();
    useEffect(() => {
        value = brokers;
    });
    return null;
}

function renderWith(serverBrokers: NgsiBroker[] | null) {
    render(
        <AquilaProviders
            config={config}
            serverBrokers={serverBrokers}
            createAdapters={() => createMockNgsiAdapter()}
            queryClient={new QueryClient()}
        >
            <Probe />
        </AquilaProviders>,
    );
}

const calls = (method: string) =>
    fetch.mock.calls
        .filter(([, init]) => (init?.method ?? "GET") === method)
        .map(([url, init]) => ({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined }));

beforeEach(() => {
    fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
});

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
});

describe("ServerBrokerSync", () => {
    it("does nothing when Aquila runs without its server", async () => {
        renderWith(null);
        await act(async () => {});
        expect(fetch).not.toHaveBeenCalled();
    });

    it("adds the brokers saved from other browsers", async () => {
        renderWith([{ id: "other", name: "Other", url: "https://other.example/ngsi-ld/v1" }]);
        await waitFor(() => expect(value.brokers.map((broker) => broker.id)).toContain("other"));
        expect(calls("PUT").map((call) => call.url)).not.toContain("/api/brokers/other");
    });

    it("saves the brokers of this browser that the server does not have", async () => {
        renderWith([]);
        await waitFor(() => expect(calls("PUT")).toHaveLength(1));
        expect(calls("PUT")[0]).toEqual({
            url: `/api/brokers/${value.brokers[0]!.id}`,
            body: expect.objectContaining({ name: "Configured", url: "https://configured.example/ngsi-ld/v1" }),
        });
    });

    it("sends a broker added or changed here", async () => {
        renderWith([]);
        await waitFor(() => expect(calls("PUT")).toHaveLength(1));

        act(() => {
            value.commands.save({ name: "Added", url: "https://added.example/ngsi-ld/v1" });
        });
        await waitFor(() => expect(calls("PUT")).toHaveLength(2));
        const added = value.brokers.find((broker) => broker.name === "Added")!;

        act(() => {
            value.commands.save({ name: "Renamed", url: added.url }, added.id);
        });
        await waitFor(() => expect(calls("PUT")).toHaveLength(3));
        expect(calls("PUT")[2]).toEqual({
            url: `/api/brokers/${added.id}`,
            body: { name: "Renamed", url: "https://added.example/ngsi-ld/v1" },
        });
    });

    it("removes a broker removed here, but not one only another browser had", async () => {
        renderWith([{ id: "other", name: "Other", url: "https://other.example/ngsi-ld/v1" }]);
        await waitFor(() => expect(value.brokers).toHaveLength(2));
        const configured = value.brokers.find((broker) => broker.id !== "other")!;

        act(() => {
            value.commands.remove(configured.id);
        });

        await waitFor(() =>
            expect(calls("DELETE")).toEqual([{ url: `/api/brokers/${configured.id}`, body: undefined }]),
        );
    });
});
