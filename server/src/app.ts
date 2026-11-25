import type { PGlite } from "@electric-sql/pglite";
import Fastify from "fastify";

export type AppOptions = {
    db: PGlite;
    logger?: boolean;
};

export function createApp({ db, logger = false }: AppOptions) {
    const app = Fastify({ logger });

    app.get("/api/health", async (request, reply) => {
        try {
            await db.query("select 1");
            return { status: "ok" };
        } catch (error) {
            request.log.error(error, "the database did not answer");
            return reply.code(503).send({ status: "unavailable" });
        }
    });

    return app;
}
