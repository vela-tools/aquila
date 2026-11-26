import type { FastifyInstance } from "fastify";

export const SECURITY_HEADERS = {
    "content-security-policy": [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self' data:",
        "img-src 'self' data: blob:",
        "connect-src 'self' http: https:",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ].join("; "),
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
} as const;

export function addSecurityHeaders(app: FastifyInstance) {
    app.addHook("onSend", async (_request, reply, payload) => {
        reply.headers(SECURITY_HEADERS);
        return payload;
    });
}
