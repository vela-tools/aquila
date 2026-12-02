const SCORPIO = `http://localhost:${process.env.SCORPIO_PORT ?? 9090}/ngsi-ld/v1`;
const AQUILA = `http://localhost:${process.env.AQUILA_PORT ?? 2362}`;
const RECEIVER = `http://localhost:${process.env.RECEIVER_PORT ?? 8099}`;

const run = Date.now().toString(36);
const brokerId = `smoke-${run}`;
const entityId = `urn:ngsi-ld:AirQualityObserved:smoke-${run}`;
const subscriptionId = `urn:ngsi-ld:Subscription:smoke-${run}`;
const tag = `smoke-${run}`;
const subscriptions = `${AQUILA}/api/brokers/${brokerId}/ngsi-ld/v1/subscriptions`;
const subscription = `${subscriptions}/${encodeURIComponent(subscriptionId)}`;
const onScorpio = `${SCORPIO}/subscriptions/${encodeURIComponent(subscriptionId)}`;

let failed = 0;
const check = (ok, name, detail = "") => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? `\n      ${detail}` : ""}`);
    if (!ok) failed++;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function request(url, init = {}) {
    const response = await fetch(url, {
        ...init,
        headers: { Accept: "application/json", "Content-Type": "application/json", ...init.headers },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const text = await response.text();
    let body;
    try {
        body = text ? JSON.parse(text) : undefined;
    } catch {
        body = text;
    }
    return { status: response.status, headers: response.headers, body };
}

async function until(name, probe, seconds = 30) {
    for (let i = 0; i < seconds; i++) {
        const value = await probe().catch(() => undefined);
        if (value) return value;
        await sleep(1000);
    }
    throw new Error(`${name} did not happen within ${seconds} s`);
}

const setPm10 = (value) =>
    request(`${SCORPIO}/entities/${encodeURIComponent(entityId)}/attrs`, {
        method: "PATCH",
        body: { pm10: { type: "Property", value } },
    });

const history = async () =>
    (
        await request(
            `${AQUILA}/api/brokers/${brokerId}/notifications?subscriptionId=${encodeURIComponent(subscriptionId)}`,
        )
    ).body;

try {
    console.log(`Scorpio ${SCORPIO}, Aquila ${AQUILA}, receiver ${RECEIVER}\n`);

    await until("Aquila answering", async () => (await request(`${AQUILA}/api/health`)).body?.status === "ok", 60);
    check(true, "Aquila answers, and its database too");

    const page = await fetch(`${AQUILA}/`);
    check(
        page.ok && (page.headers.get("content-type") ?? "").includes("text/html"),
        "Aquila serves the app",
        `status ${page.status}`,
    );
    check(
        (page.headers.get("content-security-policy") ?? "").includes("default-src 'self'"),
        "the app comes with its content security policy",
    );

    const saved = await request(`${AQUILA}/api/brokers/${brokerId}`, {
        method: "PUT",
        body: { name: "Smoke test", url: SCORPIO },
    });
    check(saved.status === 204, "a broker is saved on the server", `status ${saved.status}`);

    await until("Scorpio answering", async () => (await request(`${SCORPIO}/types`)).status === 200, 120);
    check(true, "Scorpio answers");

    const created = await request(`${SCORPIO}/entities`, {
        method: "POST",
        body: { id: entityId, type: "AirQualityObserved", pm10: { type: "Property", value: 41 } },
    });
    check(created.status === 201, "a test station is created on Scorpio", `status ${created.status}`);

    const made = await request(subscriptions, {
        method: "POST",
        body: {
            id: subscriptionId,
            type: "Subscription",
            entities: [{ type: "AirQualityObserved" }],
            watchedAttributes: ["pm10"],
            q: "pm10>50",
            notification: { endpoint: { uri: `http://receiver:8099/notify/${tag}`, accept: "application/json" } },
        },
    });
    check(made.status === 201, "the subscription is created through Aquila", JSON.stringify(made.body));

    const brokerUri = (await request(onScorpio)).body?.notification?.endpoint?.uri ?? "";
    check(
        /^http:\/\/aquila:2361\/api\/notify\/[0-9a-f-]{36}$/.test(brokerUri),
        "on Scorpio, the subscription points at Aquila",
        `uri is ${brokerUri}`,
    );

    const shownUri = (await request(subscription)).body?.notification?.endpoint?.uri;
    check(
        shownUri === `http://receiver:8099/notify/${tag}`,
        "through Aquila, the subscription shows the URI the user chose",
        `uri is ${shownUri}`,
    );

    await setPm10(64);
    const delivered = await until("a delivered notification in the history", async () => {
        const items = await history();
        return Array.isArray(items) && items.find((n) => n.status === "delivered");
    });
    check(delivered.payload?.data?.[0]?.id === entityId, "Aquila recorded the notification with its payload");

    const received = await until("the notification at the receiver", async () => {
        const items = (await request(`${RECEIVER}/notifications?tag=${tag}`)).body?.items;
        return Array.isArray(items) && items.length > 0 && items;
    });
    check(received[0].subscriptionId === subscriptionId, "Aquila forwarded the notification to the receiver");

    const changed = await request(subscription, {
        method: "PATCH",
        body: { notification: { endpoint: { uri: `http://receiver:8099/notify/${tag}?status=500` } } },
    });
    check(changed.status === 204, "the endpoint is changed through Aquila", `status ${changed.status}`);
    check(
        (await request(onScorpio)).body?.notification?.endpoint?.uri === brokerUri,
        "Scorpio keeps sending to the same Aquila address",
    );

    await setPm10(70);
    const failure = await until("a failed notification in the history", async () => {
        const items = await history();
        return Array.isArray(items) && items.find((n) => n.status === "failed");
    });
    check(/500/.test(failure.error ?? ""), "the failed delivery is recorded with the reason", failure.error);

    const removed = await request(subscription, { method: "DELETE" });
    check(removed.status === 204, "the subscription is deleted through Aquila", `status ${removed.status}`);
    const gone = await request(onScorpio);
    check(gone.status === 404, "the subscription is gone from Scorpio", `status ${gone.status}`);
} catch (error) {
    check(false, "the test ran to the end", error.message);
} finally {
    await request(`${SCORPIO}/entities/${encodeURIComponent(entityId)}`, { method: "DELETE" }).catch(() => {});
    await request(`${AQUILA}/api/brokers/${brokerId}`, { method: "DELETE" }).catch(() => {});
}

console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);
