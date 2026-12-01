import type { NgsiBroker } from "@vela-tools/ngsi";

const isObject = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);

function readBroker(value: unknown): NgsiBroker | null {
    if (!isObject(value)) return null;
    const { id, name, url, contextUrl } = value;
    if (typeof id !== "string" || typeof name !== "string" || typeof url !== "string") return null;
    return { id, name, url, ...(typeof contextUrl === "string" ? { contextUrl } : {}) };
}

export async function loadServerBrokers(): Promise<NgsiBroker[] | null> {
    try {
        const response = await fetch("/api/brokers", { cache: "no-store", headers: { Accept: "application/json" } });
        if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return null;
        const raw: unknown = await response.json();
        if (!Array.isArray(raw)) return null;
        return raw.map(readBroker).filter((broker): broker is NgsiBroker => broker !== null);
    } catch {
        return null;
    }
}

export async function saveServerBroker(broker: NgsiBroker) {
    const response = await fetch(`/api/brokers/${encodeURIComponent(broker.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: broker.name,
            url: broker.url,
            ...(broker.contextUrl ? { contextUrl: broker.contextUrl } : {}),
        }),
    });
    if (!response.ok) throw new Error(`The Aquila server answered ${response.status} when saving ${broker.name}.`);
}

export async function removeServerBroker(id: string) {
    const response = await fetch(`/api/brokers/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!response.ok) throw new Error(`The Aquila server answered ${response.status} when removing a broker.`);
}

export const serverBrokerUrl = (brokerId: string) =>
    `${window.location.origin}/api/brokers/${encodeURIComponent(brokerId)}/ngsi-ld/v1`;
