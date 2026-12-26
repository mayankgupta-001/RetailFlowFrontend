// WhatsApp click-to-chat receipts.
//
// This builds a wa.me link with the invoice text already filled in. It
// opens the cashier's own WhatsApp, so no API keys are involved and the
// customer's number is never stored or sent anywhere by us.
//
// Numbers are assumed to be Indian unless a country code is typed with
// a leading "+": a bare 10-digit mobile gets the 91 prefix, which is
// what wa.me needs.

import type { SaleResponse, StoreSettings } from "../types";
import { formatTaxRate, groupTaxByRate } from "./tax";
import { getPaymentBreakdown } from "./payments";

// wa.me links stop being reliable once they get very long, so a huge
// basket is condensed instead of producing a link the browser refuses.
const MAX_ITEMS = 12;
const MAX_MESSAGE_LENGTH = 1800;
const MAX_PRODUCT_NAME_LENGTH = 40;

export const WHATSAPP_LAST_NUMBER_KEY =
  "retailflow.whatsapp.lastNumber";

export function normalizeWhatsAppNumber(raw: string): string | null {
  const trimmed = raw.trim();

  if (!trimmed) return null;

  const digits = trimmed.replace(/\D/g, "");

  if (!digits) return null;

  // An explicit "+" is the only way to send a non-Indian number. Keep
  // the digits as typed (wa.me wants country code + subscriber number).
  if (trimmed.startsWith("+")) {
    if (digits.length < 11 || digits.length > 15) return null;
    if (digits.startsWith("0")) return null;
    return digits;
  }

  let local = digits;

  // Local numbers are sometimes dialled or pasted with a leading 0.
  if (local.length === 11 && local.startsWith("0")) {
    local = local.slice(1);
  }

  // Country code typed without "+".
  if (local.length === 12 && local.startsWith("91")) {
    local = local.slice(2);
  }

  // Indian mobiles are 10 digits and start with 6-9.
  if (local.length === 10 && /^[6-9]/.test(local)) {
    return `91${local}`;
  }

  return null;
}

function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

function itemLine(
  item: SaleResponse["items"][number]
): string {
  return `${truncate(
    item.productName,
    MAX_PRODUCT_NAME_LENGTH
  )} × ${item.quantity} — ₹${item.subtotal.toFixed(2)}`;
}

export function buildReceiptMessage(
  sale: SaleResponse,
  store?: StoreSettings | null
): string {
  const shopName = store?.shopName?.trim() || "RetailFlow";

  const header: string[] = [`*${shopName}*`];

  if (store?.address?.trim()) {
    header.push(store.address.trim());
  }

  const contact = [
    store?.phone,
    store?.gstin ? `GSTIN ${store.gstin}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  if (contact) {
    header.push(contact);
  }

  header.push("");
  header.push(`Invoice ${sale.invoiceNumber}`);
  header.push(new Date(sale.createdAt).toLocaleString());

  if (sale.soldBy) {
    header.push(`Served by ${sale.soldBy}`);
  }

  header.push("");

  const footer: string[] = [""];
  footer.push(`Subtotal: ₹${sale.subtotal.toFixed(2)}`);

  if (sale.discount > 0) {
    footer.push(`Discount: -₹${sale.discount.toFixed(2)}`);
  }

  footer.push(`Total: ₹${sale.total.toFixed(2)}`);

  // Totals are tax-inclusive, so this is a note rather than an extra
  // charge. Grouping by rate keeps a mixed basket readable.
  const taxGroups =
    sale.taxAmount != null ? groupTaxByRate(sale.items) : [];

  if (taxGroups.length > 0) {
    footer.push("GST included:");
    for (const group of taxGroups) {
      footer.push(
        `  ${formatTaxRate(group.rate)}%: ₹${group.taxAmount.toFixed(2)}`
      );
    }
  } else if (sale.taxAmount != null) {
    footer.push(`(includes GST ₹${sale.taxAmount.toFixed(2)})`);
  }

  const paymentBreakdown = getPaymentBreakdown(sale);

  if (paymentBreakdown.length > 1) {
    footer.push("Paid via split:");
    for (const payment of paymentBreakdown) {
      footer.push(`  ${payment.label}: ₹${payment.amount.toFixed(2)}`);
    }
  } else if (paymentBreakdown.length === 1) {
    footer.push(`Paid via ${paymentBreakdown[0].label}`);
  } else {
    footer.push("No payment recorded");
  }

  if (sale.voided) {
    footer.push("");
    footer.push("VOIDED — not a valid receipt");
  }

  footer.push("");
  footer.push("Thank you!");
  footer.push("");

  const assemble = (items: string[]) =>
    [...header, ...items, ...footer].join("\n");

  let items = sale.items.map(itemLine);

  if (items.length > MAX_ITEMS) {
    const hidden = items.length - MAX_ITEMS;
    items = [
      ...items.slice(0, MAX_ITEMS),
      `…and ${hidden} more item${hidden === 1 ? "" : "s"}`,
    ];
  }

  let message = assemble(items);

  if (message.length > MAX_MESSAGE_LENGTH) {
    // Fall back to a summary: totals still carry the amount and the
    // customer can ask for the printed copy.
    const count = sale.items.length;
    message = assemble([
      `${count} item${count === 1 ? "" : "s"} (details omitted)`,
    ]);
  }

  return message;
}

export function buildWhatsAppReceiptUrl(
  sale: SaleResponse,
  phone: string,
  store?: StoreSettings | null
): string | null {
  const number = normalizeWhatsAppNumber(phone);

  if (!number) return null;

  const text = encodeURIComponent(buildReceiptMessage(sale, store));

  return `https://wa.me/${number}?text=${text}`;
}

// Opens the chat in a new tab. Returns false when the browser blocked
// the pop-up, so the form can tell the cashier instead of doing nothing.
export function openWhatsAppReceipt(
  sale: SaleResponse,
  phone: string,
  store?: StoreSettings | null
): boolean {
  const url = buildWhatsAppReceiptUrl(sale, phone, store);

  if (!url) return false;

  const win = window.open("", "_blank");

  if (!win) return false;

  // Sever the opener link so the WhatsApp tab cannot reach back into
  // the POS, then navigate it to the prefilled chat.
  win.opener = null;
  win.location.href = url;

  return true;
}
