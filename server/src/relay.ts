import type { FastifyRequest } from "fastify";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const NOTIFY_PATH = new RegExp(`/api/notify/(${UUID})/?$`, "i");

export function publicBase(request: FastifyRequest, publicUrl: string | undefined) {
    return publicUrl ?? `${request.protocol}://${request.host}`;
}

export const relayUri = (base: string, relayId: string) => `${base}/api/notify/${relayId}`;

export function relayIdOf(uri: unknown) {
    if (typeof uri !== "string") return null;
    try {
        return NOTIFY_PATH.exec(new URL(uri).pathname)?.[1]?.toLowerCase() ?? null;
    } catch {
        return null;
    }
}
