// Printable barcode label sheets.
//
// A shop often needs several copies of the same label (shelf, product,
// spare). This builds one print window with a grid of labels and lets
// the browser print it, reusing the backend-rendered barcode image so
// the label matches the receipt and the product page exactly.

import type { Product } from "../types";

const BASE_URL = import.meta.env.VITE_API_BASE_URL as string;

const MAX_COPIES = 50;

interface LabelSheetOptions {
  /** Copies of each selected product. Clamped to 1-50. */
  copies?: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clampCopies(raw: number | undefined): number {
  if (!Number.isFinite(raw)) return 1;

  return Math.min(
    Math.max(Math.round(raw as number), 1),
    MAX_COPIES
  );
}

/**
 * Opens a print-ready sheet of barcode labels.
 *
 * Returns false when the browser blocked the pop-up.
 */
export function openBarcodeLabelSheet(
  products: Product[],
  options: LabelSheetOptions = {}
): boolean {
  if (products.length === 0) return false;

  const copies = clampCopies(options.copies);

  const win = window.open("", "_blank", "width=900,height=720");

  if (!win) return false;

  const labels = products
    .flatMap((product) =>
      Array.from({ length: copies }, () => `
        <div class="label">
          <div class="name">${escapeHtml(product.name)}</div>
          <img
            src="${BASE_URL}/api/products/${product.id}/barcode-image"
            alt="Barcode ${escapeHtml(product.barcode)}"
          />
          <div class="barcode">${escapeHtml(product.barcode)}</div>
          <div class="price">₹${product.sellingPrice.toFixed(2)}</div>
        </div>`)
    )
    .join("");

  win.document.write(`
    <html>
      <head>
        <title>Barcode labels</title>
        <style>
          @page { size: A4; margin: 8mm; }
          * { box-sizing: border-box; }
          html, body { margin: 0; padding: 0; }
          body { font-family: system-ui, -apple-system, sans-serif; }
          .sheet {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 4mm;
          }
          .label {
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            gap: 1mm;
            height: 32mm;
            padding: 2mm;
            border: 1px dashed #cbd5e1;
            border-radius: 2mm;
            text-align: center;
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .label .name {
            overflow: hidden;
            font-size: 10px;
            font-weight: 600;
            white-space: nowrap;
            text-overflow: ellipsis;
          }
          .label img {
            width: 100%;
            height: 12mm;
            object-fit: contain;
          }
          .label .barcode {
            font-family: ui-monospace, Menlo, Consolas, monospace;
            font-size: 9px;
            letter-spacing: 0.5px;
          }
          .label .price { font-size: 11px; font-weight: 700; }
          .actions { margin: 16px 0; display: flex; gap: 8px; }
          button {
            font-family: sans-serif;
            font-size: 13px;
            padding: 8px 16px;
            border: none;
            border-radius: 6px;
            cursor: pointer;
          }
          .print-btn { background: #2563eb; color: #fff; }
          .close-btn { background: #e5e7eb; color: #374151; }
          @media print {
            .actions { display: none; }
            .label { border-color: #e2e8f0; }
          }
        </style>
      </head>
      <body>
        <div class="actions">
          <button class="print-btn" onclick="window.print()">Print labels</button>
          <button class="close-btn" onclick="window.close()">Close</button>
        </div>
        <div class="sheet">${labels}</div>
      </body>
    </html>
  `);

  win.document.close();
  win.focus();

  return true;
}
