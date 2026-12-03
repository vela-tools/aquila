import type { Alert } from "../alert.ts";

const COLORS = {
    accent: "#7C3AED",
    accentSoft: "#F5F0FF",
    text: "#111827",
    muted: "#6b7280",
    border: "#e5e7eb",
    page: "#f3f4f6",
    alert: "#b91c1c",
};

const COMPARATORS: Record<string, string> = {
    ">": "above",
    "<": "below",
    ">=": "at or above",
    "<=": "at or below",
    "=": "equals",
    "==": "equals",
    "!=": "not equal to",
};

const escapeHtml = (value: string) =>
    value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function formatTime(date: Date | null, timeZone: string) {
    if (!date) return "-";
    return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium", timeZone }).format(date);
}

function conditionText(alert: Alert) {
    if (!alert.comparator) return `limit ${alert.threshold}`;
    const op = alert.comparator === "==" ? "=" : alert.comparator;
    return `${alert.attribute} ${op} ${alert.threshold}`;
}

const conditionLabel = (alert: Alert) =>
    COMPARATORS[alert.comparator] ? `Condition: ${COMPARATORS[alert.comparator]}` : "Limit";

export function summary(alert: Alert) {
    const equality = alert.comparator === "=" || alert.comparator === "==";
    return equality
        ? `${alert.attribute} is ${alert.value}`
        : `${alert.attribute} is ${alert.value} (${conditionText(alert)})`;
}

export const buildSubject = (alert: Alert) => `[Aquila] ${alert.name}: ${summary(alert)}`;

export function buildText(alert: Alert, timeZone: string) {
    return [
        `Aquila alert: ${alert.name}`,
        "",
        summary(alert),
        "",
        `Entity:       ${alert.entityId}`,
        `Type:         ${alert.entityType}`,
        `Time:         ${formatTime(alert.notifiedAt, timeZone)}`,
        `Subscription: ${alert.subscriptionId}`,
        "",
        "Sent by Aquila because this address is set on the subscription above. Pause or change it in Aquila.",
    ].join("\n");
}

function detailRow(label: string, value: string) {
    return `
              <tr>
                <td style="padding:8px 0;border-top:1px solid ${COLORS.border};color:${COLORS.muted};font-size:13px;width:120px;vertical-align:top;">${escapeHtml(label)}</td>
                <td style="padding:8px 0;border-top:1px solid ${COLORS.border};color:${COLORS.text};font-size:13px;word-break:break-all;">${escapeHtml(value)}</td>
              </tr>`;
}

export function buildHtml(alert: Alert, timeZone: string) {
    const valueSize = alert.value.length > 14 ? 18 : alert.value.length > 8 ? 24 : 32;
    const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
    return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(alert.name)}</title></head>
<body style="margin:0;padding:0;background:${COLORS.page};font-family:${font};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.page};padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid ${COLORS.border};border-radius:12px;overflow:hidden;">
        <tr>
          <td style="background:${COLORS.accent};padding:18px 24px;">
            <span style="color:#ffffff;font-size:20px;font-weight:700;letter-spacing:0.3px;">Aquila</span>
            <span style="color:#e9ddff;font-size:13px;padding-left:8px;">by SenLab</span>
          </td>
        </tr>
        <tr>
          <td style="padding:24px;">
            <div style="display:inline-block;background:${COLORS.accentSoft};color:${COLORS.accent};font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.6px;padding:4px 10px;border-radius:999px;">Alert triggered</div>
            <h1 style="margin:12px 0 4px;color:${COLORS.text};font-size:22px;line-height:1.3;">${escapeHtml(alert.name)}</h1>
            <p style="margin:0 0 20px;color:${COLORS.muted};font-size:14px;">${escapeHtml(formatTime(alert.notifiedAt, timeZone))}</p>

            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.accentSoft};border-radius:10px;">
              <tr>
                <td style="padding:16px 20px;vertical-align:top;">
                  <div style="color:${COLORS.muted};font-size:13px;">${escapeHtml(alert.attribute)}</div>
                  <div style="color:${COLORS.alert};font-size:${valueSize}px;font-weight:700;line-height:1.2;word-break:break-word;">${escapeHtml(alert.value)}</div>
                </td>
                <td align="right" style="padding:16px 20px;vertical-align:top;">
                  <div style="color:${COLORS.muted};font-size:13px;">${escapeHtml(conditionLabel(alert))}</div>
                  <div style="color:${COLORS.text};font-size:20px;font-weight:600;word-break:break-word;">${escapeHtml(alert.threshold)}</div>
                </td>
              </tr>
            </table>

            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;">${detailRow("Entity", alert.entityId)}${detailRow("Type", alert.entityType)}${detailRow("Subscription", alert.subscriptionId)}
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 24px;border-top:1px solid ${COLORS.border};color:${COLORS.muted};font-size:12px;line-height:1.5;">
            You get this email because this address is set on an Aquila subscription.
            Pause or change it in Aquila under Subscriptions.
          </td>
        </tr>
      </table>
      <p style="margin:12px 0 0;color:${COLORS.muted};font-size:11px;">SenLab · Aquila alerts</p>
    </td></tr>
  </table>
</body>
</html>`;
}
