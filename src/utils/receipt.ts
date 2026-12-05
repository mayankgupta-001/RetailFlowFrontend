import type {
  SaleResponse,
  SaleReturnResponse,
  StoreSettings,
} from "../types";
import { formatTaxRate, groupTaxByRate } from "./tax";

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

interface ReceiptOptions {
  // Marks the receipt as a reprint so it can't be passed off as the original.
  duplicate?: boolean;
  // Shop identity. Optional: a receipt still prints if settings can't be
  // fetched, it just falls back to the app name.
  store?: StoreSettings | null;
  // Open the browser print dialog as soon as the receipt renders.
  autoPrint?: boolean;
}

// Opens a receipt in a new window with Print / Save as PDF and Close buttons.
// Returns false if the browser blocked the pop-up.
export function openReceiptWindow(
  sale: SaleResponse,
  options: ReceiptOptions = {}
): boolean {
  const win = window.open("", "_blank", "width=380,height=640");
  if (!win) return false;

  const store = options.store ?? null;

  const shopName = store?.shopName?.trim() || "RetailFlow";

  const contactLine = [
    store?.phone,
    store?.stateCode ? `State code: ${store.stateCode}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  // Old sales have no tax snapshot, so they print exactly as before.
  const hasTaxBreakup = sale.taxAmount != null;

  // "Tax Invoice" is a legal label, so it needs a GSTIN. A shop that
  // hasn't registered still sees the breakup on its plain invoice.
  const isTaxInvoice = hasTaxBreakup && Boolean(store?.gstRegistered);

  const itemRows = sale.items
    .map((item) => {
      const meta = [
        item.hsnCode ? `HSN ${escapeHtml(item.hsnCode)}` : "",
        item.taxRate ? `${formatTaxRate(item.taxRate)}%` : "",
      ]
        .filter(Boolean)
        .join(" · ");

      return `
        <tr>
          <td style="padding:4px 0;">
            ${escapeHtml(item.productName)} × ${item.quantity}
            ${meta ? `<br /><span class="muted">${meta}</span>` : ""}
          </td>
          <td style="padding:4px 0; text-align:right; vertical-align:top;">₹${item.subtotal.toFixed(2)}</td>
        </tr>`;
    })
    .join("");

  // Grouped from the stored per-line amounts - never recomputed here.
  const taxRows = hasTaxBreakup
    ? groupTaxByRate(sale.items)
        .map(
          (group) => `
        <tr>
          <td>Taxable value (${formatTaxRate(group.rate)}%)</td>
          <td style="text-align:right;">₹${group.taxableAmount.toFixed(2)}</td>
        </tr>
        <tr>
          <td class="muted">CGST ${formatTaxRate(group.rate / 2)}%</td>
          <td style="text-align:right;">₹${group.cgstAmount.toFixed(2)}</td>
        </tr>
        <tr>
          <td class="muted">SGST ${formatTaxRate(group.rate / 2)}%</td>
          <td style="text-align:right;">₹${group.sgstAmount.toFixed(2)}</td>
        </tr>`
        )
        .join("")
    : "";

  const banners = [
    sale.voided ? "*** VOIDED - NOT A VALID RECEIPT ***" : "",
    options.duplicate ? "DUPLICATE COPY" : "",
  ]
    .filter(Boolean)
    .map((text) => `<p class="banner">${text}</p>`)
    .join("");

  win.document.write(`
    <html>
      <head>
        <title>${isTaxInvoice ? "Tax Invoice" : "Invoice"} ${escapeHtml(sale.invoiceNumber)}</title>
        <style>
          /* 80mm thermal paper: let the receipt grow as tall as it needs
             instead of forcing a page break. */
          @page { size: 80mm auto; margin: 4mm; }
          html, body { margin: 0; padding: 0; }
          body {
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            width: 72mm;
            font-size: 12px;
            line-height: 1.35;
            color: #000;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          table { width: 100%; border-collapse: collapse; }
          .total-row td { border-top: 1px dashed #000; padding-top: 6px; font-weight: bold; }
          h2 { margin: 0 0 4px 0; font-size: 16px; }
          p { margin: 2px 0; }
          .muted { color: #444; font-size: 11px; }
          .doc-title { margin-top: 6px; font-weight: bold; letter-spacing: 1px; }
          .section td { padding-top: 8px; font-weight: bold; }
          .banner { font-weight: bold; text-align: center; margin: 8px 0; }
          .actions { margin-top: 16px; display: flex; gap: 8px; }
          button {
            font-family: sans-serif;
            font-size: 13px;
            padding: 8px 16px;
            border-radius: 6px;
            border: none;
            cursor: pointer;
          }
          .print-btn { background: #2563eb; color: white; }
          .close-btn { background: #e5e7eb; color: #374151; }
          @media print {
            .actions { display: none; }
            body { width: auto; }
          }
        </style>
      </head>
      <body>
        <h2>${escapeHtml(shopName)}</h2>
        ${store?.address ? `<p class="muted">${escapeMultiline(store.address)}</p>` : ""}
        ${contactLine ? `<p class="muted">${escapeHtml(contactLine)}</p>` : ""}
        ${store?.gstin ? `<p class="muted">GSTIN: ${escapeHtml(store.gstin)}</p>` : ""}
        <p class="doc-title">${isTaxInvoice ? "TAX INVOICE" : "INVOICE"}</p>
        ${banners}
        <p>Invoice: ${escapeHtml(sale.invoiceNumber)}</p>
        <p>${new Date(sale.createdAt).toLocaleString()}</p>
        ${sale.soldBy ? `<p>Served by: ${escapeHtml(sale.soldBy)}</p>` : ""}
        <hr />
        <table>
          ${itemRows}
          <tr><td colspan="2" style="padding-top:8px;"></td></tr>
          <tr><td>Subtotal</td><td style="text-align:right;">₹${sale.subtotal.toFixed(2)}</td></tr>
          <tr><td>Discount</td><td style="text-align:right;">-₹${sale.discount.toFixed(2)}</td></tr>
          ${
            hasTaxBreakup
              ? `<tr class="section"><td colspan="2">GST included</td></tr>${taxRows}`
              : ""
          }
          <tr class="total-row"><td>Total</td><td style="text-align:right;">₹${sale.total.toFixed(2)}</td></tr>
        </table>
        <p>Paid via ${escapeHtml(sale.paymentMethod)}</p>
        <div class="actions">
          <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
          <button class="close-btn" onclick="window.close()">Close</button>
        </div>
      </body>
    </html>
  `);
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
  const win = window.open("", "_blank", "width=380,height=640");
  if (!win) return false;

  const store = options.store ?? null;
  const shopName = store?.shopName?.trim() || "RetailFlow";

  const contactLine = [
    store?.phone,
    store?.stateCode ? `State code: ${store.stateCode}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const itemRows = saleReturn.items
    .map(
      (item) => `
        <tr>
          <td style="padding:4px 0;">${escapeHtml(item.productName)} × ${item.quantity}</td>
          <td style="padding:4px 0; text-align:right; vertical-align:top;">₹${item.refundAmount.toFixed(2)}</td>
        </tr>`
    )
    .join("");

  const banners = [
    options.duplicate ? "DUPLICATE COPY" : "",
    saleReturn.restocked ? "" : "ITEMS NOT RESTOCKED (DAMAGED)",
  ]
    .filter(Boolean)
    .map((text) => `<p class="banner">${text}</p>`)
    .join("");

  win.document.write(`
    <html>
      <head>
        <title>Credit Note ${escapeHtml(
          saleReturn.creditNoteNumber ?? saleReturn.returnNumber
        )}</title>
        <style>
          @page { size: 80mm auto; margin: 4mm; }
          html, body { margin: 0; padding: 0; }
          body {
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            width: 72mm;
            font-size: 12px;
            line-height: 1.35;
            color: #000;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          table { width: 100%; border-collapse: collapse; }
          .total-row td { border-top: 1px dashed #000; padding-top: 6px; font-weight: bold; }
          h2 { margin: 0 0 4px 0; font-size: 16px; }
          p { margin: 2px 0; }
          .muted { color: #444; font-size: 11px; }
          .doc-title { margin-top: 6px; font-weight: bold; letter-spacing: 1px; }
          .section td { padding-top: 8px; font-weight: bold; }
          .banner { font-weight: bold; text-align: center; margin: 8px 0; }
          .actions { margin-top: 16px; display: flex; gap: 8px; }
          button {
            font-family: sans-serif;
            font-size: 13px;
            padding: 8px 16px;
            border-radius: 6px;
            border: none;
            cursor: pointer;
          }
          .print-btn { background: #2563eb; color: white; }
          .close-btn { background: #e5e7eb; color: #374151; }
          @media print {
            .actions { display: none; }
            body { width: auto; }
          }
        </style>
      </head>
      <body>
        <h2>${escapeHtml(shopName)}</h2>
        ${store?.address ? `<p class="muted">${escapeMultiline(store.address)}</p>` : ""}
        ${contactLine ? `<p class="muted">${escapeHtml(contactLine)}</p>` : ""}
        ${store?.gstin ? `<p class="muted">GSTIN: ${escapeHtml(store.gstin)}</p>` : ""}
        <p class="doc-title">CREDIT NOTE</p>
        ${banners}
        <p>Credit note: ${escapeHtml(
          saleReturn.creditNoteNumber ?? saleReturn.returnNumber
        )}</p>
        <p>Against invoice: ${escapeHtml(saleReturn.invoiceNumber)}</p>
        <p>Return: ${escapeHtml(saleReturn.returnNumber)}</p>
        <p>${new Date(
          saleReturn.reviewedAt ?? saleReturn.createdAt
        ).toLocaleString()}</p>
        ${saleReturn.reviewedBy ? `<p>Approved by: ${escapeHtml(saleReturn.reviewedBy)}</p>` : ""}
        ${saleReturn.reason ? `<p class="muted">Reason: ${escapeHtml(saleReturn.reason)}</p>` : ""}
        <hr />
        <table>
          ${itemRows}
          <tr><td colspan="2" style="padding-top:8px;"></td></tr>
          <tr><td>Taxable value</td><td style="text-align:right;">₹${saleReturn.taxableAmount.toFixed(2)}</td></tr>
          <tr><td class="muted">CGST</td><td style="text-align:right;">₹${saleReturn.cgstAmount.toFixed(2)}</td></tr>
          <tr><td class="muted">SGST</td><td style="text-align:right;">₹${saleReturn.sgstAmount.toFixed(2)}</td></tr>
          <tr class="total-row"><td>Refund</td><td style="text-align:right;">₹${saleReturn.refundAmount.toFixed(2)}</td></tr>
        </table>
        <p>Refunded via ${escapeHtml(saleReturn.refundMethod)}</p>
        <div class="actions">
          <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
          <button class="close-btn" onclick="window.close()">Close</button>
        </div>
      </body>
    </html>
  `);
  win.document.close();
  win.focus();

  if (options.autoPrint) {
    win.addEventListener("load", () => win.print());
  }

  return true;
}
