import { asc, eq } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import type { Db } from "../db.ts";
import { brokers } from "../db/schema.ts";

export type BrokerRoutesOptions = {
    db: Db;
    allowedBrokerUrls: readonly string[];
};

type Broker = { name: string; url: string; contextUrl?: string };

const params = {
    type: "object",
    required: ["id"],
    properties: { id: { type: "string", pattern: "^[A-Za-z0-9._-]{1,100}$" } },
} as const;

const body = {
    type: "object",
    required: ["name", "url"],
    additionalProperties: false,
    properties: {
        name: { type: "string", minLength: 1, maxLength: 200 },
        url: { type: "string", pattern: "^https?://", maxLength: 2000 },
        contextUrl: { type: "string", pattern: "^https?://", maxLength: 2000 },
    },
} as const;

export const brokerRoutes: FastifyPluginAsync<BrokerRoutesOptions> = async (app, { db, allowedBrokerUrls }) => {
    const allowed = (url: string) =>
        allowedBrokerUrls.length === 0 || allowedBrokerUrls.some((prefix) => url.startsWith(prefix));

    app.get("/brokers", async () => {
        const rows = await db.select().from(brokers).orderBy(asc(brokers.name), asc(brokers.id));
        return rows.map(({ id, name, url, contextUrl }) => ({ id, name, url, ...(contextUrl ? { contextUrl } : {}) }));
    });

    app.put<{ Params: { id: string }; Body: Broker }>(
        "/brokers/:id",
        { schema: { params, body } },
        async (request, reply) => {
            const { id } = request.params;
            const name = request.body.name.trim();
            const url = request.body.url.trim();
            const contextUrl = request.body.contextUrl?.trim() || null;
            if (!allowed(url)) {
                return reply.code(400).send({
                    statusCode: 400,
                    error: "Bad Request",
                    message: `${url} is not on the server's list of allowed brokers.`,
                });
            }
            await db
                .insert(brokers)
                .values({ id, name, url, contextUrl })
                .onConflictDoUpdate({ target: brokers.id, set: { name, url, contextUrl, updatedAt: new Date() } });
            return reply.code(204).send();
        },
    );

    app.delete<{ Params: { id: string } }>("/brokers/:id", { schema: { params } }, async (request, reply) => {
        await db.delete(brokers).where(eq(brokers.id, request.params.id));
        return reply.code(204).send();
    });
};
