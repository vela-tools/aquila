import type { FastifyPluginAsync } from "fastify";
import { allows } from "../allowList.ts";
import type { Db } from "../db.ts";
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

        const uri = String(relay.endpoint.uri);
        if (!allows(allowedEndpointUrls, uri)) {
            request.log.warn(`notification for ${relay.subscriptionId} not delivered: ${uri} is no longer allowed`);
            return reply.code(502).send();
        }

        const headers: Record<string, string> = {};
        for (const [name, value] of Object.entries(request.headers)) {
            if (value === undefined || DROPPED_HEADERS.has(name)) continue;
            headers[name] = Array.isArray(value) ? value.join(", ") : value;
        }
        const body = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);

        let failure: string | null = null;
        try {
            const response = await fetch(uri, {
                method: "POST",
                headers,
                body: new Uint8Array(body),
                signal: AbortSignal.timeout(ENDPOINT_TIMEOUT_MS),
            });
            await response.body?.cancel();
            if (!response.ok) failure = `the endpoint answered ${response.status}`;
        } catch (error) {
            failure = `the endpoint could not be reached: ${(error as Error).message}`;
        }

        if (failure) {
            request.log.warn(`notification for ${relay.subscriptionId} not delivered: ${failure}`);
            return reply.code(502).send();
        }
        return reply.code(204).send();
    });
};
