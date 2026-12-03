import { useState } from "react";
import { Select, Stack, TextInput } from "@mantine/core";
import { useSubscriptionEditorContext } from "@vela-tools/ui";
import { deliveryUri, parseDelivery, useDeliveryChannels, type DeliveryKind } from "../delivery";

const KINDS: { value: DeliveryKind; label: string }[] = [
    { value: "webhook", label: "Webhook" },
    { value: "email", label: "Email" },
    { value: "sms", label: "SMS" },
];

const FIELDS: Record<DeliveryKind, { label: string; placeholder: string; description: string }> = {
    webhook: {
        label: "Notification URI",
        placeholder: "https://example.org/notify",
        description: "Aquila sends each notification here.",
    },
    email: {
        label: "Email address",
        placeholder: "ana@example.com",
        description: "Aquila emails each notification to this address.",
    },
    sms: {
        label: "Phone number",
        placeholder: "+386 40 123 456",
        description: "With the country code. Aquila sends each notification by SMS.",
    },
};

export function DeliveryField() {
    const { values, setField, invalid, locked } = useSubscriptionEditorContext("Delivery");
    const channels = useDeliveryChannels();
    const current = parseDelivery(values.endpoint);
    const [kind, setKind] = useState<DeliveryKind>(current.kind);
    const lockReason = locked?.endpoint;

    const kinds = KINDS.filter(({ value }) => channels[value] || value === current.kind);
    const address = current.kind === kind ? current.address : "";
    const field = FIELDS[kind];

    const choose = (value: string | null) => {
        if (!value || value === kind) return;
        setKind(value as DeliveryKind);
        setField("endpoint", "");
    };

    return (
        <Stack gap="xs">
            {kinds.length > 1 && (
                <Select
                    label="Deliver by"
                    size="xs"
                    data={kinds}
                    value={kind}
                    onChange={choose}
                    allowDeselect={false}
                    disabled={Boolean(lockReason)}
                />
            )}
            <TextInput
                label={field.label}
                description={lockReason ?? field.description}
                placeholder={field.placeholder}
                size="xs"
                type={kind === "email" ? "email" : kind === "sms" ? "tel" : "text"}
                value={address}
                error={invalid.has("endpoint")}
                disabled={Boolean(lockReason)}
                onChange={(event) => setField("endpoint", deliveryUri(kind, event.currentTarget.value))}
            />
        </Stack>
    );
}
