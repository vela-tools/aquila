import type { Relay } from "./db/relays.ts";

export type Alert = {
    name: string;
    attribute: string;
    value: string;
    comparator: string;
    threshold: string;
    entityId: string;
    entityType: string;
    notifiedAt: Date | null;
    subscriptionId: string;
};

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
    value !== null && typeof value === "object" && !Array.isArray(value);

const SIMPLE_CONDITION = /^\s*([\w.:@-]+)\s*(==|!=|>=|<=|>|<|=)\s*(.+?)\s*$/;

const text = (value: unknown) => {
    if (value === undefined || value === null) return "-";
    return typeof value === "object" ? JSON.stringify(value) : String(value);
};

const valueOf = (attribute: unknown) => (isObject(attribute) && "value" in attribute ? attribute.value : attribute);

function firstAttribute(entity: Json) {
    return Object.keys(entity).find((key) => !["id", "type", "@context"].includes(key));
}

export function alertOf(relay: Relay, payload: unknown): Alert {
    const notification = isObject(payload) ? payload : {};
    const entity = Array.isArray(notification.data) && isObject(notification.data[0]) ? notification.data[0] : {};
    const condition = relay.q && !/[;|]/.test(relay.q) ? SIMPLE_CONDITION.exec(relay.q) : null;

    const attribute = condition?.[1] ?? relay.watchedAttributes?.[0] ?? firstAttribute(entity) ?? "-";
    const notifiedAt = typeof notification.notifiedAt === "string" ? new Date(notification.notifiedAt) : null;

    return {
        name: relay.name || relay.subscriptionId,
        attribute,
        value: text(valueOf(entity[attribute])),
        comparator: condition?.[2] ?? "",
        threshold: condition ? condition[3]!.replace(/^"(.*)"$/, "$1") : (relay.q ?? "-"),
        entityId: text(entity.id),
        entityType: text(entity.type),
        notifiedAt: notifiedAt && !Number.isNaN(notifiedAt.getTime()) ? notifiedAt : null,
        subscriptionId: relay.subscriptionId,
    };
}
