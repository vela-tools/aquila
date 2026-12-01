import type { FastifyPluginAsync } from "fastify";
import type { Db } from "../db.ts";
import { listNotifications } from "../db/notifications.ts";

export type NotificationRoutesOptions = { db: Db };

const querystring = {
    type: "object",
    properties: {
        subscriptionId: { type: "string", minLength: 1 },
        limit: { type: "integer", minimum: 1, maximum: 1000, default: 100 },
    },
} as const;

export const notificationRoutes: FastifyPluginAsync<NotificationRoutesOptions> = async (app, { db }) => {
    app.get<{ Params: { brokerId: string }; Querystring: { subscriptionId?: string; limit: number } }>(
        "/brokers/:brokerId/notifications",
        { schema: { querystring } },
        async (request) => {
            const rows = await listNotifications(db, {
                brokerId: request.params.brokerId,
                subscriptionId: request.query.subscriptionId,
                limit: request.query.limit,
            });
            return rows.map((row) => ({
                id: row.id,
                subscriptionId: row.subscriptionId,
                receivedAt: row.receivedAt.toISOString(),
                ...(row.notifiedAt ? { notifiedAt: row.notifiedAt.toISOString() } : {}),
                status: row.status,
                source: "aquila",
                ...(row.responseStatus !== null ? { responseStatus: row.responseStatus } : {}),
                ...(row.error ? { error: row.error } : {}),
                payload: row.payload,
            }));
        },
    );
};
