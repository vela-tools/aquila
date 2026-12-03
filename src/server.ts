import type { NgsiBroker, Notification, NotificationSource } from "@vela-tools/ngsi";
import { WEBHOOK_ONLY, type DeliveryChannels } from "./delivery";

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

function readNotification(value: unknown): Notification | null {
    if (!isObject(value) || typeof value.id !== "string" || typeof value.subscriptionId !== "string") return null;
    return {
        id: value.id,
        subscriptionId: value.subscriptionId,
        receivedAt: typeof value.receivedAt === "string" ? value.receivedAt : "",
        status: value.status === "delivered" ? "delivered" : "failed",
        source: typeof value.source === "string" ? value.source : undefined,
        payload: value.payload,
    };
}

export function createServerNotifications(brokerId: string): NotificationSource {
    return {
        async list(query, opts) {
            const params = new URLSearchParams();
            if (query.subscriptionId) params.set("subscriptionId", query.subscriptionId);
            if (query.limit !== undefined) params.set("limit", String(query.limit));
            const search = params.size > 0 ? `?${params}` : "";
            const response = await fetch(`/api/brokers/${encodeURIComponent(brokerId)}/notifications${search}`, {
                signal: opts?.signal,
                headers: { Accept: "application/json" },
            });
            if (!response.ok) throw new Error(`The Aquila server answered ${response.status} for the notifications.`);
            const raw: unknown = await response.json();
            if (!Array.isArray(raw)) return [];
            return raw
                .map(readNotification)
                .filter((notification): notification is Notification => notification !== null);
        },
    };
}

export async function loadServerChannels(): Promise<DeliveryChannels> {
    try {
        const response = await fetch("/api/channels", { cache: "no-store", headers: { Accept: "application/json" } });
        if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return WEBHOOK_ONLY;
        const raw: unknown = await response.json();
        if (!isObject(raw)) return WEBHOOK_ONLY;
        return { webhook: true, email: raw.email === true, sms: raw.sms === true };
    } catch {
        return WEBHOOK_ONLY;
    }
}
