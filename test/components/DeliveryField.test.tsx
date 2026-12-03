import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SubscriptionEditorProvider, theme, type SubscriptionEditorContextValue } from "@vela-tools/ui";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { DeliveryField } from "../../src/components/DeliveryField";
import { DeliveryChannelsContext, WEBHOOK_ONLY, type DeliveryChannels } from "../../src/delivery";

let endpoint = "";

function Editor({ initial }: { initial: string }) {
    const [value, setValue] = useState(initial);
    const context = {
        values: { endpoint: value },
        setField: (_field: string, next: string) => {
            endpoint = next;
            setValue(next);
        },
        invalid: new Set(),
        availableAttributes: [],
        submitting: false,
        submit: () => {},
    } as unknown as SubscriptionEditorContextValue;
    return (
        <SubscriptionEditorProvider value={context}>
            <DeliveryField />
        </SubscriptionEditorProvider>
    );
}

function renderField(channels: DeliveryChannels, initial = "") {
    render(
        <MantineProvider theme={theme}>
            <DeliveryChannelsContext.Provider value={channels}>
                <Editor initial={initial} />
            </DeliveryChannelsContext.Provider>
        </MantineProvider>,
    );
}

afterEach(() => {
    cleanup();
    endpoint = "";
});

describe("DeliveryField", () => {
    it("is the plain notification URI when the server can only deliver to webhooks", () => {
        renderField(WEBHOOK_ONLY);

        expect(screen.queryByLabelText("Deliver by")).toBeNull();
        fireEvent.change(screen.getByLabelText("Notification URI"), {
            target: { value: "https://example.org/notify" },
        });
        expect(endpoint).toBe("https://example.org/notify");
    });

    it("writes an email address as a mailto: URI", async () => {
        renderField({ webhook: true, email: true, sms: true });

        fireEvent.click(screen.getByRole("combobox", { name: "Deliver by" }));
        fireEvent.click(await screen.findByRole("option", { name: "Email" }));
        fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "ana@example.com" } });

        expect(endpoint).toBe("mailto:ana@example.com");
    });

    it("writes a phone number as an sms: URI", async () => {
        renderField({ webhook: true, email: false, sms: true });

        fireEvent.click(screen.getByRole("combobox", { name: "Deliver by" }));
        expect(screen.queryByRole("option", { name: "Email" })).toBeNull();
        fireEvent.click(await screen.findByRole("option", { name: "SMS" }));
        fireEvent.change(screen.getByLabelText("Phone number"), { target: { value: "+386 40 123 456" } });

        expect(endpoint).toBe("sms:+38640123456");
    });

    it("shows the address of a subscription notified by email", () => {
        renderField({ webhook: true, email: true, sms: false }, "mailto:ana@example.com");

        expect(screen.getByRole("combobox", { name: "Deliver by" })).toHaveProperty("value", "Email");
        expect(screen.getByLabelText("Email address")).toHaveProperty("value", "ana@example.com");
    });
});
