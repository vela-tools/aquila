import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import type { FrontendConfig } from "./config.ts";
import { addSecurityHeaders } from "./security.ts";
import { addFrontendCaching } from "./caching.ts";
import fastifyCompress from "@fastify/compress";
import type { BrokerUrlMap } from "./brokerUrl.ts";
import type { Db } from "./db.ts";
import { brokerRoutes } from "./routes/brokers.ts";
import { subscriptionRoutes } from "./routes/subscriptions.ts";
import { notifyRoutes } from "./routes/notify.ts";
import { notificationRoutes } from "./routes/notifications.ts";
import type { EmailConfig } from "./email/scaleway.ts";
import type { SmsConfig } from "./sms/gatewayapi.ts";

export type AppOptions = {
    db: Db;
    staticDir?: string;
    frontend?: FrontendConfig;
    logger?: boolean;
    allowedBrokerUrls?: readonly string[];
    allowedEndpointUrls?: readonly string[];
    brokerUrlMap?: BrokerUrlMap;
    publicUrl?: string;
    email?: EmailConfig;
    fetch?: typeof globalThis.fetch;
    timeZone?: string;
    sms?: SmsConfig;
};

export function createApp({
    db,
    staticDir,
    frontend = { brokerName: "", brokerUrl: "" },
    allowedBrokerUrls = [],
    allowedEndpointUrls = [],
    brokerUrlMap = [],
    publicUrl,
    email,
    sms,
    timeZone = "UTC",
    fetch = globalThis.fetch,
    logger = false,
}: AppOptions) {
    const app = Fastify({ logger });
    addSecurityHeaders(app);
    app.register(fastifyCompress);

    app.get("/api/health", async (request, reply) => {
        try {
            db.$client.prepare("select 1").get();
            return { status: "ok" };
        } catch (error) {
            request.log.error(error, "the database did not answer");
            return reply.code(503).send({ status: "unavailable" });
        }
    });

    app.get("/api/channels", async () => ({ webhook: true, email: email !== undefined, sms: sms !== undefined }));
    app.register(brokerRoutes, { prefix: "/api", db, allowedBrokerUrls });
    app.register(subscriptionRoutes, {
        prefix: "/api",
        db,
        publicUrl,
        allowedBrokerUrls,
        allowedEndpointUrls,
        brokerUrlMap,
        channels: { email: email !== undefined, sms: sms !== undefined },
        fetch,
    });
    app.register(notifyRoutes, { prefix: "/api", db, fetch, allowedEndpointUrls, email, timeZone, sms });
    app.register(notificationRoutes, { prefix: "/api", db });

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
