export type EmailConfig = {
    secretKey: string;
    projectId: string;
    region: string;
    from: string;
};

export type EmailMessage = { to: string; subject: string; text: string; html: string };

export class EmailError extends Error {
    readonly status: number | null;

    constructor(message: string, status: number | null) {
        super(message);
        this.status = status;
    }
}

export async function sendEmail(config: EmailConfig, fetch: typeof globalThis.fetch, message: EmailMessage) {
    const response = await fetch(
        `https://api.scaleway.com/transactional-email/v1alpha1/regions/${encodeURIComponent(config.region)}/emails`,
        {
            method: "POST",
            headers: { "X-Auth-Token": config.secretKey, "Content-Type": "application/json" },
            body: JSON.stringify({
                project_id: config.projectId,
                from: { email: config.from, name: "Aquila" },
                to: [{ email: message.to }],
                subject: message.subject,
                text: message.text,
                html: message.html,
            }),
            signal: AbortSignal.timeout(10_000),
        },
    );
    if (!response.ok) {
        const detail = (await response.text()).slice(0, 300);
        throw new EmailError(`Scaleway answered ${response.status}: ${detail}`, response.status);
    }
    await response.body?.cancel();
    return response.status;
}
