import type {
  SaleResponse,
  SaleReturnResponse,
  StoreSettings,
} from "../types";
import { formatTaxRate, groupTaxByRate } from "./tax";
import { getPaymentBreakdown } from "./payments";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Preserves the line breaks an admin typed into the address field.
function escapeMultiline(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, "<br />");
}

function formatMoney(value: number): string {
  return `₹${value.toFixed(2)}`;
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface ReceiptOptions {
  // Marks the receipt as a reprint so it can't be passed off as the original.
  duplicate?: boolean;
  // Shop identity. Optional: a receipt still prints if settings can't be
  // fetched, it just falls back to the app name.
  store?: StoreSettings | null;
  // Open the browser print dialog as soon as the receipt renders.
  autoPrint?: boolean;
}

const RECEIPT_STYLES = `
  :root {
    color-scheme: light;
    --paper: #f3efe5;
    --paper-light: #fffdf7;
    --ink: #161713;
    --rule: rgba(22, 23, 19, 0.2);
    --muted: rgba(22, 23, 19, 0.55);
    --indigo: #4338ca;
  }

  * { box-sizing: border-box; }

  @page { size: 80mm 297mm; margin: 4mm; }

  html,
  body {
    margin: 0;
    padding: 0;
    background: var(--paper);
    color: var(--ink);
  }

  body {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
    line-height: 1.45;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .screen {
    min-height: 100vh;
    padding: 24px 14px 32px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
  }

  .actions {
    width: 100%;
    max-width: 80mm;
    display: flex;
    gap: 8px;
  }

  .actions button {
    flex: 1;
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid var(--ink);
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.01em;
    cursor: pointer;
    transition: opacity 120ms ease;
  }

  .actions button:hover { opacity: 0.84; }

  .print-btn {
    background: var(--indigo);
    border-color: var(--indigo) !important;
    color: var(--paper-light);
  }

  .close-btn {
    background: var(--paper-light);
    color: var(--ink);
  }

  .screen-note {
    margin: 0;
    color: var(--muted);
    font-size: 9px;
    letter-spacing: 0.1em;
    text-align: center;
    text-transform: uppercase;
  }

  .receipt {
    position: relative;
    width: 80mm;
    max-width: 100%;
    overflow: hidden;
    padding: 8mm 7mm 11mm;
    background: var(--paper-light);
    border: 1px solid rgba(22, 23, 19, 0.14);
    box-shadow: 7px 7px 0 rgba(22, 23, 19, 0.1);
  }

  /* A screen-only scalloped edge makes the preview read as torn paper. */
  .receipt::after {
    content: "";
    position: absolute;
    right: 0;
    bottom: -1px;
    left: 0;
    height: 8px;
    pointer-events: none;
    background-image: radial-gradient(
      circle at 5px 8px,
      var(--paper) 5px,
      transparent 5.5px
    );
    background-repeat: repeat-x;
    background-size: 10px 8px;
  }

  .receipt-head { text-align: center; }

  .eyebrow {
    margin: 0 0 7px;
    color: var(--muted);
    font-size: 9px;
    font-weight: 500;
    letter-spacing: 0.22em;
    text-transform: uppercase;
  }

  .shop-name {
    margin: 0;
    font-family: Georgia, "Times New Roman", serif;
    font-size: 26px;
    font-style: italic;
    font-weight: 600;
    letter-spacing: -0.025em;
    line-height: 1;
  }

  .shop-meta {
    margin: 5px auto 0;
    max-width: 60mm;
    color: var(--muted);
    font-size: 10px;
    line-height: 1.55;
  }

  .doc-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 13px;
    padding-top: 9px;
    border-top: 1px solid var(--ink);
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.13em;
    text-transform: uppercase;
  }

  .doc-copy {
    color: var(--muted);
    font-weight: 500;
    letter-spacing: 0.08em;
  }

  .banner {
    margin: 8px 0 0;
    padding: 5px 7px;
    border: 1px solid var(--ink);
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-align: center;
    text-transform: uppercase;
  }

  .banner-void {
    background: var(--ink);
    color: var(--paper-light);
  }

  .meta {
    display: grid;
    gap: 3px;
    margin-top: 10px;
  }

  .meta-row {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    font-size: 10px;
  }

  .meta-label {
    color: var(--muted);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .meta-value {
    font-weight: 600;
    text-align: right;
  }

  .rule {
    margin: 10px 0;
    border-top: 1px dashed var(--rule);
  }

  .items {
    width: 100%;
    border-collapse: collapse;
  }

  .items th {
    padding: 0 0 4px;
    color: var(--muted);
    font-size: 9px;
    font-weight: 500;
    letter-spacing: 0.12em;
    text-align: left;
    text-transform: uppercase;
  }

  .items th.amount,
  .items td.amount { text-align: right; }

  .items td {
    padding: 6px 0;
    border-top: 1px dashed var(--rule);
    vertical-align: top;
  }

  .items tr:first-child td { border-top: 0; }

  .item-name {
    display: block;
    font-size: 11px;
    font-weight: 600;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }

  .item-meta {
    display: block;
    margin-top: 2px;
    color: var(--muted);
    font-size: 9px;
    line-height: 1.4;
  }

  .amount {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }

  .totals { display: grid; gap: 4px; }

  .total-row {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    font-size: 10px;
  }

  .total-label {
    color: var(--muted);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .total-value {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }

  .tax-group {
    margin-top: 8px;
    padding-top: 7px;
    border-top: 1px dashed var(--rule);
  }

  .tax-head {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 3px;
    font-size: 9px;
    font-weight: 600;
    letter-spacing: 0.09em;
    text-transform: uppercase;
  }

  .grand {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 10px;
    margin-top: 10px;
    padding-top: 8px;
    border-top: 2px solid var(--ink);
  }

  .grand-label {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .grand-value {
    font-size: 19px;
    font-weight: 700;
    letter-spacing: -0.04em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .payment {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 10px;
    padding-top: 9px;
    border-top: 1px dashed var(--rule);
    font-size: 9px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .payment-split {
    display: block;
  }

  .payment-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .payment-lines {
    display: grid;
    gap: 4px;
    margin-top: 6px;
  }

  .payment-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .payment-line .pill {
    min-width: 44px;
    text-align: center;
  }

  .pill {
    padding: 3px 8px;
    border: 1px solid var(--ink);
    border-radius: 999px;
    font-size: 8px;
    font-weight: 700;
    letter-spacing: 0.1em;
  }

  .receipt-foot {
    margin-top: 16px;
    text-align: center;
  }

  .thanks {
    margin: 0;
    font-family: Georgia, "Times New Roman", serif;
    font-size: 17px;
    font-style: italic;
    line-height: 1.2;
  }

  .foot-note {
    margin: 4px 0 0;
    color: var(--muted);
    font-size: 9px;
    letter-spacing: 0.04em;
  }

  .foot-code {
    margin: 10px 0 0;
    color: var(--muted);
    font-size: 9px;
    letter-spacing: 0.24em;
    text-transform: uppercase;
  }

  @media (max-width: 360px) {
    .receipt { padding: 7mm 5mm 11mm; }
    .shop-name { font-size: 23px; }
  }

  @media print {
    html,
    body { background: #fff; }

    .screen {
      display: block;
      min-height: 0;
      padding: 0;
    }

    .actions,
    .screen-note,
    .receipt::after { display: none !important; }

    .receipt {
      width: 72mm;
      max-width: 100%;
      margin: 0 auto;
      overflow: visible;
      padding: 0;
      border: 0;
      background: #fff;
      box-shadow: none;
    }

    body { font-size: 11px; }
  }
`;

function buildDocument(
  title: string,
  printLabel: string,
  receiptMarkup: string
): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <style>${RECEIPT_STYLES}</style>
  </head>
  <body>
    <main class="screen">
      <div class="actions">
        <button class="print-btn" type="button" onclick="window.print()">${escapeHtml(
          printLabel
        )}</button>
        <button class="close-btn" type="button" onclick="window.close()">Close</button>
      </div>
      ${receiptMarkup}
      <p class="screen-note">80 mm thermal document · Print or save as PDF</p>
    </main>
  </body>
</html>`;
}

function storeHeader(store: StoreSettings | null): string {
  const shopName = store?.shopName?.trim() || "RetailFlow";
  const contact = [
    store?.phone,
    store?.stateCode ? `State ${store.stateCode}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return `
    <header class="receipt-head">
      <p class="eyebrow">Store receipt</p>
      <h1 class="shop-name">${escapeHtml(shopName)}</h1>
      ${
        store?.address
          ? `<p class="shop-meta">${escapeMultiline(store.address)}</p>`
          : ""
      }
      ${contact ? `<p class="shop-meta">${escapeHtml(contact)}</p>` : ""}
      ${
        store?.gstin
          ? `<p class="shop-meta">GSTIN ${escapeHtml(store.gstin)}</p>`
          : ""
      }
    </header>`;
}

function taxBreakup(items: SaleResponse["items"]): string {
  return groupTaxByRate(items)
    .map(
      (group) => `
        <div class="tax-group">
          <div class="tax-head">
            <span>GST ${formatTaxRate(group.rate)}% included</span>
            <span>${formatMoney(group.taxAmount)}</span>
          </div>
        </div>`
    )
    .join("");
}

function saleItemRows(items: SaleResponse["items"]): string {
  return items
    .map((item) => {
      const unitPrice =
        item.quantity > 0 ? item.subtotal / item.quantity : item.subtotal;
      const meta = [
        item.hsnCode ? `HSN ${escapeHtml(item.hsnCode)}` : "",
        item.taxRate ? `GST ${formatTaxRate(item.taxRate)}%` : "",
      ]
        .filter(Boolean)
        .join(" · ");

      return `
        <tr>
          <td>
            <span class="item-name">${escapeHtml(item.productName)}</span>
            <span class="item-meta">${item.quantity} × ${formatMoney(
              unitPrice
            )}${meta ? ` · ${meta}` : ""}</span>
          </td>
          <td class="amount">${formatMoney(item.subtotal)}</td>
        </tr>`;
    })
    .join("");
}

function receiptPaymentMarkup(sale: SaleResponse): string {
  const breakdown = getPaymentBreakdown(sale);

  if (breakdown.length <= 1) {
    const label = breakdown[0]?.label ?? "No payment";

    return `
      <div class="payment">
        <span>Paid via</span>
        <span class="pill">${escapeHtml(label)}</span>
      </div>`;
  }

  const lines = breakdown
    .map(
      (line) => `
        <div class="payment-line">
          <span class="pill">${escapeHtml(line.label)}</span>
          <span>${formatMoney(line.amount)}</span>
        </div>`
    )
    .join("");

  return `
    <div class="payment payment-split">
      <div class="payment-row">
        <span>Paid via</span>
        <span>Split</span>
      </div>
      <div class="payment-lines">${lines}</div>
    </div>`;
}

function returnItemRows(items: SaleReturnResponse["items"]): string {
  return items
    .map((item) => {
      const unitPrice =
        item.quantity > 0 ? item.refundAmount / item.quantity : item.refundAmount;

      return `
        <tr>
          <td>
            <span class="item-name">${escapeHtml(item.productName)}</span>
            <span class="item-meta">${item.quantity} × ${formatMoney(
              unitPrice
            )}</span>
          </td>
          <td class="amount">${formatMoney(item.refundAmount)}</td>
        </tr>`;
    })
    .join("");
}

// Opens a receipt in a new window with Print / Save as PDF and Close buttons.
// Returns false if the browser blocked the pop-up.
export function openReceiptWindow(
  sale: SaleResponse,
  options: ReceiptOptions = {}
): boolean {
  const win = window.open("", "_blank", "width=420,height=820");
  if (!win) return false;

  const store = options.store ?? null;
  const hasTaxBreakup = sale.taxAmount != null;
  const isTaxInvoice = hasTaxBreakup && Boolean(store?.gstRegistered);

  const receiptMarkup = `
    <article class="receipt">
      ${storeHeader(store)}
      <div class="doc-line">
        <span>${isTaxInvoice ? "Tax invoice" : "Invoice"}</span>
        <span class="doc-copy">${
          options.duplicate ? "Duplicate copy" : "Original"
        }</span>
      </div>
      ${
        sale.voided
          ? `<p class="banner banner-void">Voided — not a valid receipt</p>`
          : ""
      }
      <div class="meta">
        <div class="meta-row">
          <span class="meta-label">Invoice</span>
          <span class="meta-value">${escapeHtml(sale.invoiceNumber)}</span>
        </div>
        <div class="meta-row">
          <span class="meta-label">Date</span>
          <span class="meta-value">${escapeHtml(
            formatDateTime(sale.createdAt)
          )}</span>
        </div>
        ${
          sale.soldBy
            ? `<div class="meta-row">
                <span class="meta-label">Served by</span>
                <span class="meta-value">${escapeHtml(sale.soldBy)}</span>
              </div>`
            : ""
        }
      </div>

      <div class="rule"></div>

      <table class="items">
        <thead>
          <tr>
            <th>Item</th>
            <th class="amount">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${saleItemRows(sale.items)}
        </tbody>
      </table>

      <div class="rule"></div>

      <div class="totals">
        <div class="total-row">
          <span class="total-label">Subtotal</span>
          <span class="total-value">${formatMoney(sale.subtotal)}</span>
        </div>
        ${
          sale.discount > 0
            ? `<div class="total-row">
                <span class="total-label">Discount</span>
                <span class="total-value">−${formatMoney(sale.discount)}</span>
              </div>`
            : ""
        }
        ${hasTaxBreakup ? taxBreakup(sale.items) : ""}
        <div class="grand">
          <span class="grand-label">Total</span>
          <span class="grand-value">${formatMoney(sale.total)}</span>
        </div>
      </div>

      ${receiptPaymentMarkup(sale)}

      <footer class="receipt-foot">
        <p class="thanks">Thank you</p>
        <p class="foot-note">Keep this receipt for returns</p>
        <p class="foot-code">${escapeHtml(sale.invoiceNumber)}</p>
      </footer>
    </article>`;

  win.document.write(
    buildDocument(
      `${isTaxInvoice ? "Tax Invoice" : "Invoice"} ${sale.invoiceNumber}`,
      "Print receipt",
      receiptMarkup
    )
  );
  win.document.close();
  win.focus();

  if (options.autoPrint) {
    // Give the browser a tick to lay the document out before printing.
    win.addEventListener("load", () => win.print());
  }

  return true;
}

// Opens an approved return's credit note. Mirrors the receipt layout so
// it prints on the same 80mm roll.
export function openCreditNoteWindow(
  saleReturn: SaleReturnResponse,
  options: ReceiptOptions = {}
): boolean {
  const win = window.open("", "_blank", "width=420,height=820");
  if (!win) return false;

  const store = options.store ?? null;
  const creditNoteNumber =
    saleReturn.creditNoteNumber ?? saleReturn.returnNumber;

  const receiptMarkup = `
    <article class="receipt">
      ${storeHeader(store)}
      <div class="doc-line">
        <span>Credit note</span>
        <span class="doc-copy">${
          options.duplicate ? "Duplicate copy" : "Original"
        }</span>
      </div>
      ${
        saleReturn.restocked
          ? ""
          : `<p class="banner">Items not restocked (damaged)</p>`
      }
      <div class="meta">
        <div class="meta-row">
          <span class="meta-label">Credit note</span>
          <span class="meta-value">${escapeHtml(creditNoteNumber)}</span>
        </div>
        <div class="meta-row">
          <span class="meta-label">Against invoice</span>
          <span class="meta-value">${escapeHtml(saleReturn.invoiceNumber)}</span>
        </div>
        <div class="meta-row">
          <span class="meta-label">Return</span>
          <span class="meta-value">${escapeHtml(saleReturn.returnNumber)}</span>
        </div>
        <div class="meta-row">
          <span class="meta-label">Date</span>
          <span class="meta-value">${escapeHtml(
            formatDateTime(saleReturn.reviewedAt ?? saleReturn.createdAt)
          )}</span>
        </div>
        ${
          saleReturn.reviewedBy
            ? `<div class="meta-row">
                <span class="meta-label">Approved by</span>
                <span class="meta-value">${escapeHtml(
                  saleReturn.reviewedBy
                )}</span>
              </div>`
            : ""
        }
        ${
          saleReturn.reason
            ? `<div class="meta-row">
                <span class="meta-label">Reason</span>
                <span class="meta-value">${escapeHtml(
                  saleReturn.reason
                )}</span>
              </div>`
            : ""
        }
      </div>

      <div class="rule"></div>

      <table class="items">
        <thead>
          <tr>
            <th>Item</th>
            <th class="amount">Refund</th>
          </tr>
        </thead>
        <tbody>
          ${returnItemRows(saleReturn.items)}
        </tbody>
      </table>

      <div class="rule"></div>

      <div class="totals">
        <div class="total-row">
          <span class="total-label">Taxable value</span>
          <span class="total-value">${formatMoney(
            saleReturn.taxableAmount
          )}</span>
        </div>
        <div class="total-row">
          <span class="total-label">GST</span>
          <span class="total-value">${formatMoney(saleReturn.taxAmount)}</span>
        </div>
        <div class="grand">
          <span class="grand-label">Refund</span>
          <span class="grand-value">${formatMoney(
            saleReturn.refundAmount
          )}</span>
        </div>
      </div>

      <div class="payment">
        <span>Refunded via</span>
        <span class="pill">${escapeHtml(saleReturn.refundMethod)}</span>
      </div>

      <footer class="receipt-foot">
        <p class="thanks">Refund processed</p>
        <p class="foot-note">Keep this credit note for your records</p>
        <p class="foot-code">${escapeHtml(creditNoteNumber)}</p>
      </footer>
    </article>`;

  win.document.write(
    buildDocument(
      `Credit Note ${creditNoteNumber}`,
      "Print credit note",
      receiptMarkup
    )
  );
  win.document.close();
  win.focus();

  if (options.autoPrint) {
    win.addEventListener("load", () => win.print());
  }

  return true;
}
