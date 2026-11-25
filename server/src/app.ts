import type { PGlite } from "@electric-sql/pglite";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";

export type AppOptions = {
    db: PGlite;
    staticDir?: string;
    logger?: boolean;
};

export function createApp({ db, staticDir, logger = false }: AppOptions) {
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

    if (staticDir) {
        app.register(fastifyStatic, { root: staticDir });

        app.setNotFoundHandler((request, reply) => {
            if ((request.method === "GET" || request.method === "HEAD") && isPage(request.url)) {
                return reply.sendFile("index.html");
            }
            return reply.code(404).send({
                statusCode: 404,
                error: "Not Found",
                message: `Route ${request.method}:${request.url} not found`,
            });
        });
    }

    return app;
}

const isPage = (url: string) => {
    const path = url.split("?")[0] ?? "/";
    return !path.startsWith("/api/") && !path.startsWith("/assets/") && !path.startsWith("/licenses/");
};
