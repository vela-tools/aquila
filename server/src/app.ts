import type { PGlite } from "@electric-sql/pglite";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import type { FrontendConfig } from "./config.ts";
import { addSecurityHeaders } from "./security.ts";
import { addFrontendCaching } from "./caching.ts";

export type AppOptions = {
    db: PGlite;
    staticDir?: string;
    frontend?: FrontendConfig;
    logger?: boolean;
};

export function createApp({ db, staticDir, frontend = { brokerName: "", brokerUrl: "" }, logger = false }: AppOptions) {
    const app = Fastify({ logger });
    addSecurityHeaders(app);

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
        addFrontendCaching(app);
        app.register(fastifyStatic, { root: staticDir, cacheControl: false });

        app.get("/config.json", async (_request, reply) => {
            reply.header("cache-control", "no-store");
            return frontend;
        });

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
