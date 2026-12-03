import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { allows } from "../allowList.ts";
import { serverUrlOf, type BrokerUrlMap } from "../brokerUrl.ts";
import type { Db } from "../db.ts";
import { brokers } from "../db/schema.ts";
import { publicBase, relayIdOf, relayUri } from "../relay.ts";
import { relayOf, relaysById, removeRelay, saveRelay, updateRelayDetails, type RelayDetails } from "../db/relays.ts";
import { channelOf, isMessageUri } from "../channels.ts";

export type SubscriptionRoutesOptions = {
    db: Db;
    publicUrl: string | undefined;
    allowedBrokerUrls: readonly string[];
    allowedEndpointUrls: readonly string[];
    brokerUrlMap: BrokerUrlMap;
    fetch: typeof globalThis.fetch;
    channels: { email: boolean; sms: boolean };
};

type Params = { brokerId: string; subscriptionId?: string };
type Json = Record<string, unknown>;

const PASSED_REQUEST_HEADERS = ["accept", "content-type", "link"];
const PASSED_RESPONSE_HEADERS = ["content-type", "link", "location", "ngsild-results-count"];
const BROKER_TIMEOUT_MS = 10_000;

const isObject = (value: unknown): value is Json =>
    value !== null && typeof value === "object" && !Array.isArray(value);

const endpointOf = (subscription: unknown): Json | null => {
    if (!isObject(subscription) || !isObject(subscription.notification)) return null;
    return isObject(subscription.notification.endpoint) ? subscription.notification.endpoint : null;
};

const withEndpoint = (subscription: Json, endpoint: Json): Json => {
    const notification = isObject(subscription.notification) ? subscription.notification : {};
    return { ...subscription, notification: { ...notification, endpoint } };
};

const relayable = (endpoint: Json | null): endpoint is Json =>
    endpoint !== null && channelOf(endpoint.uri) !== null && relayIdOf(endpoint.uri) === null;

function detailsOf(body: Json): RelayDetails {
    const details: RelayDetails = {};
    if ("subscriptionName" in body)
        details.name = typeof body.subscriptionName === "string" ? body.subscriptionName : null;
    if ("q" in body) details.q = typeof body.q === "string" ? body.q : null;
    if ("watchedAttributes" in body) {
        const attributes = body.watchedAttributes;
        details.watchedAttributes = Array.isArray(attributes)
            ? attributes.filter((attribute): attribute is string => typeof attribute === "string")
            : null;
    }
    return details;
}

function createdId(sent: Json, response: Response, answer: unknown) {
    if (typeof sent.id === "string") return sent.id;
    const location = response.headers.get("location");
    if (location) return decodeURIComponent(location.replace(/\/+$/, "").split("/").pop() ?? "");
    return isObject(answer) && typeof answer.id === "string" ? answer.id : null;
}

export const subscriptionRoutes: FastifyPluginAsync<SubscriptionRoutesOptions> = async (app, options) => {
    const { db, publicUrl, allowedBrokerUrls, allowedEndpointUrls, brokerUrlMap, channels, fetch } = options;

    const parseJson = app.getDefaultJsonParser("error", "error");
    app.removeContentTypeParser("application/json");
    app.addContentTypeParser(
        ["application/json", "application/ld+json"],
        { parseAs: "string" },
        (request, body: string, done) => (body === "" ? done(null, undefined) : parseJson(request, body, done)),
    );

    function refusalOf(endpoint: Json | null) {
        if (!isMessageUri(endpoint?.uri)) return null;
        const channel = channelOf(endpoint?.uri);
        if (!channel) return `${String(endpoint?.uri)} is not a valid email address or international phone number.`;
        if (channel.kind === "email" && !channels.email) return "Email is not configured on this Aquila server.";
        if (channel.kind === "sms" && !channels.sms) return "SMS is not configured on this Aquila server.";
        return null;
    }

    async function proxy(request: FastifyRequest<{ Params: Params }>, reply: FastifyReply) {
        const { brokerId, subscriptionId } = request.params;
        const [broker] = await db.select().from(brokers).where(eq(brokers.id, brokerId));
        if (!broker) {
            return reply
                .code(404)
                .send({ statusCode: 404, error: "Not Found", message: `Unknown broker ${brokerId}.` });
        }
        if (!allows(allowedBrokerUrls, broker.url)) {
            return reply.code(403).send({
                statusCode: 403,
                error: "Forbidden",
                message: `${broker.url} is not on the server's list of allowed brokers.`,
            });
        }

        const method = request.method;
        let sent: Json | undefined;
        let relay: { relayId: string; endpoint: Json } | undefined;
        if (method === "POST" || method === "PATCH") {
            if (!isObject(request.body)) {
                return reply.code(400).send({
                    statusCode: 400,
                    error: "Bad Request",
                    message: "The subscription must be a JSON object.",
                });
            }
            sent = request.body;
            const endpoint = endpointOf(sent);
            const refusal = refusalOf(endpoint);
            if (refusal) {
                return reply.code(400).send({ statusCode: 400, error: "Bad Request", message: refusal });
            }
            if (relayable(endpoint)) {
                if (channelOf(endpoint.uri)?.kind === "webhook" && !allows(allowedEndpointUrls, String(endpoint.uri))) {
                    return reply.code(400).send({
                        statusCode: 400,
                        error: "Bad Request",
                        message: `${String(endpoint.uri)} is not on the server's list of allowed notification endpoints.`,
                    });
                }
                const existing =
                    method === "PATCH" && subscriptionId ? await relayOf(db, { brokerId, subscriptionId }) : null;
                relay = { relayId: existing?.relayId ?? randomUUID(), endpoint };
                sent = withEndpoint(sent, {
                    ...endpoint,
                    uri: relayUri(publicBase(request, publicUrl), relay.relayId),
                });
            }
        }

        const headers: Record<string, string> = {};
        for (const name of PASSED_REQUEST_HEADERS) {
            const value = request.headers[name];
            if (typeof value === "string") headers[name] = value;
        }
        const search = request.url.includes("?") ? request.url.slice(request.url.indexOf("?")) : "";
        const target = `${serverUrlOf(brokerUrlMap, broker.url).replace(/\/+$/, "")}/subscriptions${subscriptionId ? `/${encodeURIComponent(subscriptionId)}` : ""}${search}`;

        let response: Response;
        try {
            response = await fetch(target, {
                method,
                headers,
                body: sent ? JSON.stringify(sent) : undefined,
                signal: AbortSignal.timeout(BROKER_TIMEOUT_MS),
            });
        } catch (error) {
            request.log.warn(`broker ${broker.name} at ${target} did not answer: ${(error as Error).message}`);
            return reply.code(502).send({
                statusCode: 502,
                error: "Bad Gateway",
                message: `Broker ${broker.name} did not answer: ${(error as Error).message}`,
            });
        }

        const text = await response.text();
        let answer: unknown;
        try {
            answer = text ? JSON.parse(text) : undefined;
        } catch {
            answer = undefined;
        }

        if (response.ok) {
            if (relay && sent) {
                const id = method === "POST" ? createdId(sent, response, answer) : subscriptionId;
                if (id) await saveRelay(db, { brokerId, subscriptionId: id, ...relay }, detailsOf(sent));
            } else if (method === "PATCH" && sent && subscriptionId) {
                await updateRelayDetails(db, { brokerId, subscriptionId }, detailsOf(sent));
            } else if (method === "DELETE" && subscriptionId) {
                await removeRelay(db, { brokerId, subscriptionId });
            }
        }

        let body: string | undefined = text || undefined;
        if (method === "GET" && response.ok && answer !== undefined) {
            body = JSON.stringify(await restoreEndpoints(answer));
        }

        for (const name of PASSED_RESPONSE_HEADERS) {
            const value = response.headers.get(name);
            if (value) reply.header(name, value);
        }
        return reply.code(response.status).send(body);
    }

    async function restoreEndpoints(answer: unknown) {
        const list = Array.isArray(answer) ? answer : [answer];
        const ids = list.map((item) => relayIdOf(endpointOf(item)?.uri)).filter((id): id is string => id !== null);
        const relays = await relaysById(db, ids);
        const restore = (item: unknown) => {
            const endpoint = endpointOf(item);
            const relay = relays.get(relayIdOf(endpoint?.uri) ?? "");
            return relay && endpoint && isObject(item) ? withEndpoint(item, { ...endpoint, ...relay.endpoint }) : item;
        };
        return Array.isArray(answer) ? answer.map(restore) : restore(answer);
    }

    const base = "/brokers/:brokerId/ngsi-ld/v1/subscriptions";
    app.get(base, proxy);
    app.post(base, proxy);
    app.get(`${base}/:subscriptionId`, proxy);
    app.patch(`${base}/:subscriptionId`, proxy);
    app.delete(`${base}/:subscriptionId`, proxy);
};
