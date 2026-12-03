import type { FastifyPluginAsync } from "fastify";
import { allows } from "../allowList.ts";
import type { Db } from "../db.ts";
import { addNotification } from "../db/notifications.ts";
import { relayById } from "../db/relays.ts";
import { alertOf, type Alert } from "../alert.ts";
import { channelOf } from "../channels.ts";
import { EmailError, sendEmail, type EmailConfig } from "../email/scaleway.ts";
import { buildHtml, buildSubject, buildText } from "../email/template.ts";
import { SmsError, sendSms, smsText, type SmsConfig } from "../sms/gatewayapi.ts";

export type NotifyRoutesOptions = {
    db: Db;
    fetch: typeof globalThis.fetch;
    allowedEndpointUrls: readonly string[];
    email: EmailConfig | undefined;
    sms: SmsConfig | undefined;
    timeZone: string;
};

type Outcome = { responseStatus: number | null; failure: string | null };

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
    { db, fetch, allowedEndpointUrls, email, sms, timeZone },
) => {
    async function forward(url: string, incoming: Record<string, string | string[] | undefined>, body: Buffer) {
        if (!allows(allowedEndpointUrls, url)) {
            return {
                responseStatus: null,
                failure: `${url} is no longer on the server's list of allowed notification endpoints`,
            };
        }
        const headers: Record<string, string> = {};
        for (const [name, value] of Object.entries(incoming)) {
            if (value === undefined || DROPPED_HEADERS.has(name)) continue;
            headers[name] = Array.isArray(value) ? value.join(", ") : value;
        }
        try {
            const response = await fetch(url, {
                method: "POST",
                headers,
                body: new Uint8Array(body),
                signal: AbortSignal.timeout(ENDPOINT_TIMEOUT_MS),
            });
            await response.body?.cancel();
            return {
                responseStatus: response.status,
                failure: response.ok ? null : `the endpoint answered ${response.status}`,
            };
        } catch (error) {
            return { responseStatus: null, failure: `the endpoint could not be reached: ${(error as Error).message}` };
        }
    }

    async function emailAlert(to: string, alert: Alert): Promise<Outcome> {
        if (!email) return { responseStatus: null, failure: "email is not configured on this Aquila server" };
        try {
            const status = await sendEmail(email, fetch, {
                to,
                subject: buildSubject(alert),
                text: buildText(alert, timeZone),
                html: buildHtml(alert, timeZone),
            });
            return { responseStatus: status, failure: null };
        } catch (error) {
            return {
                responseStatus: error instanceof EmailError ? error.status : null,
                failure: `the email could not be sent: ${(error as Error).message}`,
            };
        }
    }

    async function smsAlert(to: string, alert: Alert): Promise<Outcome> {
        if (!sms) return { responseStatus: null, failure: "SMS is not configured on this Aquila server" };
        try {
            const status = await sendSms(sms, fetch, { to, text: smsText(alert) });
            return { responseStatus: status, failure: null };
        } catch (error) {
            return {
                responseStatus: error instanceof SmsError ? error.status : null,
                failure: `the SMS could not be sent: ${(error as Error).message}`,
            };
        }
    }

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
        const channel = channelOf(relay.endpoint.uri);
        const outcome: Outcome = !channel
            ? { responseStatus: null, failure: "the endpoint is not a URI Aquila can deliver to" }
            : channel.kind === "webhook"
              ? await forward(channel.url, request.headers, body)
              : channel.kind === "email"
                ? await emailAlert(channel.address, alertOf(relay, payload))
                : await smsAlert(channel.number, alertOf(relay, payload));

        const { responseStatus, failure } = outcome;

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
