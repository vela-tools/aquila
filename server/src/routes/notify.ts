import type { FastifyPluginAsync } from "fastify";
import { allows } from "../allowList.ts";
import type { Db } from "../db.ts";
import { addNotification } from "../db/notifications.ts";
import { relayById } from "../db/relays.ts";

export type NotifyRoutesOptions = {
    db: Db;
    fetch: typeof globalThis.fetch;
    allowedEndpointUrls: readonly string[];
};

const DROPPED_HEADERS = new Set([
    "host",
    "connection",
    "content-length",
    "transfer-encoding",
    "keep-alive",
    "upgrade",
    "accept-encoding",
    "expect",
    "te",
    "trailer",
    "proxy-authorization",
    "proxy-connection",
]);

const ENDPOINT_TIMEOUT_MS = 10_000;

function readPayload(body: Buffer): unknown {
    if (body.length === 0) return null;
    const text = body.toString("utf8");
    try {
        return JSON.parse(text);
    } catch {
        return { body: text };
    }
}

function notifiedAtOf(payload: unknown) {
    if (payload === null || typeof payload !== "object" || !("notifiedAt" in payload)) return null;
    const date = new Date(String(payload.notifiedAt));
    return Number.isNaN(date.getTime()) ? null : date;
}

const params = {
    type: "object",
    required: ["relayId"],
    properties: { relayId: { type: "string", format: "uuid" } },
} as const;

export const notifyRoutes: FastifyPluginAsync<NotifyRoutesOptions> = async (
    app,
    { db, fetch, allowedEndpointUrls },
) => {
    app.removeAllContentTypeParsers();
    app.addContentTypeParser("*", { parseAs: "buffer" }, (_request, body, done) => done(null, body));

    app.post<{ Params: { relayId: string } }>("/notify/:relayId", { schema: { params } }, async (request, reply) => {
        const relay = await relayById(db, request.params.relayId.toLowerCase());
        if (!relay) {
            return reply.code(404).send({
                statusCode: 404,
                error: "Not Found",
                message: "No subscription is relayed to this address.",
            });
        }

        const body = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
        const payload = readPayload(body);
        const uri = String(relay.endpoint.uri);

        let responseStatus: number | null = null;
        let failure: string | null = null;
        if (!allows(allowedEndpointUrls, uri)) {
            failure = `${uri} is no longer on the server's list of allowed notification endpoints`;
        } else {
            const headers: Record<string, string> = {};
            for (const [name, value] of Object.entries(request.headers)) {
                if (value === undefined || DROPPED_HEADERS.has(name)) continue;
                headers[name] = Array.isArray(value) ? value.join(", ") : value;
            }
            try {
                const response = await fetch(uri, {
                    method: "POST",
                    headers,
                    body: new Uint8Array(body),
                    signal: AbortSignal.timeout(ENDPOINT_TIMEOUT_MS),
                });
                await response.body?.cancel();
                responseStatus = response.status;
                if (!response.ok) failure = `the endpoint answered ${response.status}`;
            } catch (error) {
                failure = `the endpoint could not be reached: ${(error as Error).message}`;
            }
        }

        try {
            await addNotification(db, {
                brokerId: relay.brokerId,
                subscriptionId: relay.subscriptionId,
                notifiedAt: notifiedAtOf(payload),
                status: failure ? "failed" : "delivered",
                responseStatus,
                error: failure,
                payload,
            });
        } catch (error) {
            request.log.error(error, `could not record the notification for ${relay.subscriptionId}`);
        }

        if (failure) {
            request.log.warn(`notification for ${relay.subscriptionId} not delivered: ${failure}`);
            return reply.code(502).send();
        }
        return reply.code(204).send();
    });
};
