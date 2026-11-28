/**
 * Messaging module. Real channel available without credentials: WhatsApp click-to-chat
 * (wa.me deep link with prefilled text, opened on the shopkeeper's phone). Automated
 * provider delivery is not configured in this prototype, so any "send" that is not the
 * WhatsApp link is recorded as SIMULATED and labelled as such in the UI.
 */
export type Channel = "whatsapp_link" | "simulated";

export interface DeliveryLog {
  id: string;
  customerId: string;
  channel: Channel;
  text: string;
  language: string;
  at: string;
  status: "opened_whatsapp" | "simulated_delivered";
  label: string;
}

export function normalisePhone(phone?: string): string | null {
  if (!phone) return null;
  const d = phone.replace(/\D/g, "");
  if (d.length === 10) return "91" + d;
  if (d.length === 12 && d.startsWith("91")) return d;
  if (d.length >= 11 && d.length <= 15) return d;
  return null;
}

export function whatsappLink(text: string, phone?: string): string {
  const p = normalisePhone(phone);
  const q = encodeURIComponent(text);
  return p ? `https://wa.me/${p}?text=${q}` : `https://wa.me/?text=${q}`;
}

export function makeDelivery(customerId: string, text: string, language: string, channel: Channel): DeliveryLog {
  return {
    id: `msg_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    customerId,
    channel,
    text,
    language,
    at: new Date().toISOString(),
    status: channel === "whatsapp_link" ? "opened_whatsapp" : "simulated_delivered",
    label: channel === "whatsapp_link" ? "Opened in WhatsApp (sent by you)" : "Simulated delivery — no SMS/WhatsApp API credentials configured",
  };
}
